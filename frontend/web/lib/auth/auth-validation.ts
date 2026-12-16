const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") {
    return "/dashboard";
  }
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\")
  ) {
    return "/dashboard";
  }
  if (trimmed === "/today") {
    return "/dashboard";
  }
  return trimmed;
}

export function validateEmailField(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return "Enter your email address.";
  }
  if (!EMAIL_PATTERN.test(trimmed)) {
    return "Enter a valid email, like name@example.com.";
  }
  return null;
}

export function validateNameField(name: string): string | null {
  if (!name.trim()) {
    return "Enter your full name.";
  }
  return null;
}

export function validatePasswordField(
  password: string,
  mode: "login" | "register"
): string | null {
  if (!password) {
    return "Enter your password.";
  }
  if (mode === "register" && password.length < 8) {
    return "Use at least 8 characters.";
  }
  return null;
}

export function getPasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3;
  label: string;
  meetsMinLength: boolean;
} {
  if (!password) {
    return { score: 0, label: "", meetsMinLength: false };
  }
  if (password.length < 8) {
    return { score: 1, label: "Too short", meetsMinLength: false };
  }
  if (password.length < 12) {
    return { score: 2, label: "Good", meetsMinLength: true };
  }
  return { score: 3, label: "Strong", meetsMinLength: true };
}

export function mapAuthServerError(
  status: number,
  code: string | undefined,
  message: string,
  mode: "login" | "register"
): string {
  if (status === 429) {
    return message || "Too many attempts. Please wait a moment and try again.";
  }
  if (mode === "login" && (status === 401 || code === "INVALID_CREDENTIALS")) {
    return "That email and password don't match.";
  }
  if (mode === "register" && (status === 409 || code === "EMAIL_IN_USE")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (status >= 500) {
    return "Something went wrong on our end. Please try again.";
  }
  return message || "Something went wrong. Please try again.";
}
