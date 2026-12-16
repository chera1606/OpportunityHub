import ipaddress
import re
import socket
from typing import Callable, Optional
from urllib.parse import urljoin, urlparse
import xml.etree.ElementTree as ET

import httpx

from src.guardrails.safety import GuardrailViolation

ALLOWED_URL_PORTS = {80, 443}
DEFAULT_MAX_FEED_BYTES = 2 * 1024 * 1024  # 2 MB
DEFAULT_MAX_REDIRECTS = 3

_UNSAFE_XML_PATTERN = re.compile(r"<!\s*(DOCTYPE|ENTITY)\b", re.IGNORECASE)


def resolve_and_validate_public_url(
    url: str,
    resolver: Optional[Callable[[str], list[str]]] = None,
) -> tuple[str, str]:
    """
    Validates that a user-submitted URL uses http/https on standard ports (80/443)
    and does not resolve to loopback, private LAN, or cloud metadata IPs (SSRF defense).
    Returns (cleaned_url, first_validated_ip) so callers can pin DNS and avoid TOCTOU.
    """
    cleaned = url.strip()
    if not cleaned:
        raise GuardrailViolation("INVALID_URL", "URL cannot be empty.")

    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise GuardrailViolation(
            "INVALID_URL",
            "Only valid http:// or https:// URLs are supported.",
        )

    try:
        port = parsed.port
    except ValueError as exc:
        raise GuardrailViolation("INVALID_URL", "Invalid URL port.") from exc

    if port is not None and port not in ALLOWED_URL_PORTS:
        raise GuardrailViolation(
            "SSRF_BLOCKED",
            f"Port {port} is not permitted. Only standard HTTP/HTTPS ports (80, 443) are allowed.",
        )

    hostname = parsed.hostname.lower()
    if hostname in {"localhost"} or hostname.endswith((".local", ".internal")):
        raise GuardrailViolation(
            "SSRF_BLOCKED",
            "Access to internal or loopback hostnames is blocked.",
        )

    stripped_host = hostname.strip("[]")
    try:
        literal_ip = ipaddress.ip_address(stripped_host)
        resolved_ips = [str(literal_ip)]
    except ValueError:
        if resolver is not None:
            resolved_ips = resolver(hostname)
        else:
            try:
                addr_info = socket.getaddrinfo(hostname, None)
                resolved_ips = [info[4][0] for info in addr_info if info[4]]
            except socket.gaierror as exc:
                raise GuardrailViolation(
                    "INVALID_URL",
                    f"Could not resolve hostname '{hostname}'.",
                ) from exc

    if not resolved_ips:
        raise GuardrailViolation(
            "INVALID_URL",
            f"Hostname '{hostname}' returned no IP addresses.",
        )

    for ip_str in resolved_ips:
        try:
            ip_obj = ipaddress.ip_address(ip_str)
        except ValueError as exc:
            raise GuardrailViolation("INVALID_URL", "Invalid resolved IP address.") from exc

        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
        ):
            raise GuardrailViolation(
                "SSRF_BLOCKED",
                "Access to private, loopback, or metadata IP addresses is blocked.",
            )

    return cleaned, resolved_ips[0]


def validate_public_url(
    url: str,
    resolver: Optional[Callable[[str], list[str]]] = None,
) -> str:
    """Validates a public URL against SSRF rules and returns the cleaned URL."""
    cleaned, _ = resolve_and_validate_public_url(url, resolver=resolver)
    return cleaned


def build_pinned_request_target(
    url: str,
    pinned_ip: str,
) -> tuple[str, dict[str, str], dict[str, object]]:
    """
    Rewrites a validated URL to connect directly to `pinned_ip` while preserving
    the original `Host` header and TLS `sni_hostname` extension (prevents DNS rebinding).
    """
    parsed = urlparse(url)
    formatted_ip = f"[{pinned_ip}]" if ":" in pinned_ip else pinned_ip
    pinned_netloc = f"{formatted_ip}:{parsed.port}" if parsed.port else formatted_ip
    pinned_url = parsed._replace(netloc=pinned_netloc).geturl()
    extra_headers = {"Host": parsed.netloc} if parsed.netloc else {}
    extensions: dict[str, object] = (
        {"sni_hostname": parsed.hostname}
        if parsed.scheme == "https" and parsed.hostname
        else {}
    )
    return pinned_url, extra_headers, extensions


def fetch_public_text(
    url: str,
    *,
    max_bytes: int = DEFAULT_MAX_FEED_BYTES,
    timeout: float = 15.0,
    max_redirects: int = DEFAULT_MAX_REDIRECTS,
    headers: Optional[dict[str, str]] = None,
    client: Optional[httpx.Client] = None,
    resolver: Optional[Callable[[str], list[str]]] = None,
    pin_dns: Optional[bool] = None,
) -> tuple[str, str, str]:
    """
    Safely fetches a public text/HTML/XML resource with:
      - SSRF validation on the initial URL and every redirect hop
      - DNS IP pinning in production to prevent DNS rebinding (TOCTOU)
      - Streaming response download capped at `max_bytes` to prevent OOM
    Returns (final_url, content_type, body_text).
    """
    current_url, pinned_ip = resolve_and_validate_public_url(url, resolver=resolver)
    owns_client = client is None
    should_pin_dns = (client is None) if pin_dns is None else pin_dns
    active_client = client or httpx.Client(
        timeout=timeout,
        follow_redirects=False,
        headers=headers or {"User-Agent": "OpportunityHub/1.0"},
    )

    try:
        for _ in range(max_redirects + 1):
            if should_pin_dns:
                target_url, pin_headers, extensions = build_pinned_request_target(
                    current_url, pinned_ip
                )
            else:
                target_url, pin_headers, extensions = current_url, {}, {}

            with active_client.stream(
                "GET",
                target_url,
                headers=pin_headers,
                extensions=extensions,
            ) as response:
                if 300 <= response.status_code < 400 and response.headers.get("location"):
                    next_url = urljoin(current_url, response.headers["location"])
                    current_url, pinned_ip = resolve_and_validate_public_url(
                        next_url, resolver=resolver
                    )
                    continue

                response.raise_for_status()

                chunks: list[bytes] = []
                total_bytes = 0
                for chunk in response.iter_bytes():
                    if not chunk:
                        continue
                    total_bytes += len(chunk)
                    if total_bytes > max_bytes:
                        raise GuardrailViolation(
                            "RESPONSE_TOO_LARGE",
                            f"Remote response exceeded maximum allowed size of {max_bytes} bytes.",
                        )
                    chunks.append(chunk)

                encoding = response.encoding or "utf-8"
                body_text = b"".join(chunks).decode(encoding, errors="replace")
                content_type = response.headers.get("content-type", "").lower()
                return current_url, content_type, body_text

        raise GuardrailViolation("FETCH_FAILED", "Too many HTTP redirects.")
    finally:
        if owns_client:
            active_client.close()


def safe_parse_xml(
    xml_text: str,
    *,
    max_bytes: int = DEFAULT_MAX_FEED_BYTES,
) -> ET.Element:
    """
    Parses RSS/Atom XML safely by enforcing size bounds and rejecting <!DOCTYPE>
    and <!ENTITY> declarations (blocking XXE and Billion Laughs expansion).
    """
    if not xml_text or not xml_text.strip():
        raise GuardrailViolation("EMPTY_INPUT", "RSS/Atom XML feed is empty.")

    if len(xml_text.encode("utf-8")) > max_bytes:
        raise GuardrailViolation(
            "RESPONSE_TOO_LARGE",
            f"XML feed exceeds maximum allowed size of {max_bytes} bytes.",
        )

    if _UNSAFE_XML_PATTERN.search(xml_text):
        raise GuardrailViolation(
            "UNSAFE_XML",
            "XML feed blocked: DOCTYPE and ENTITY declarations are not permitted.",
        )

    try:
        return ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise GuardrailViolation(
            "INVALID_XML",
            f"Malformed RSS/Atom XML feed: {exc}",
        ) from exc
