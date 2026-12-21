export const ROLE_SUGGESTIONS: readonly string[] = [
  // Software & Engineering
  "Software Engineer",
  "Software Engineering Intern",
  "Frontend Developer",
  "Backend Developer",
  "Full Stack Developer",
  "Mobile App Developer",
  "Web Developer",
  "DevOps Engineer",
  "Cloud Engineer",
  "QA Engineer",
  "Cybersecurity Analyst",
  "Systems Administrator",
  "IT Support Specialist",
  // Data & AI
  "Data Analyst",
  "Data Scientist",
  "Machine Learning Engineer",
  "AI Engineer",
  "Business Intelligence Analyst",
  "Data Engineer",
  // Design & Creative
  "UI/UX Designer",
  "Product Designer",
  "Graphic Designer",
  "Video Editor",
  "Motion Graphics Designer",
  "Content Creator",
  "Photographer / Videographer",
  // Product, Business & Finance
  "Product Manager",
  "Project Manager",
  "Business Analyst",
  "Financial Analyst",
  "Accountant",
  "Investment Analyst",
  "Management Trainee",
  "Operations Coordinator",
  "Supply Chain Analyst",
  // Marketing, Sales & Comms
  "Digital Marketing Specialist",
  "Social Media Manager",
  "Content Writer",
  "Copywriter",
  "SEO Specialist",
  "Sales & Business Development",
  "Customer Success Specialist",
  // Research, Academia & Impact
  "Research Assistant",
  "Teaching Assistant",
  "Graduate Trainee",
  "Program Coordinator",
  "Grant Writer",
  "Public Health Analyst",
  "Policy & Research Intern",
  // Core Engineering & Science
  "Civil Engineer",
  "Mechanical Engineer",
  "Electrical Engineer",
  "Architecture Intern",
  "Laboratory Technician",
  "Human Resources Coordinator",
];

export const SKILL_SUGGESTIONS: readonly string[] = [
  // Programming & Web
  "Python",
  "PyTorch",
  "PySpark",
  "JavaScript",
  "TypeScript",
  "React",
  "Next.js",
  "Node.js",
  "HTML & CSS",
  "Tailwind CSS",
  "Java",
  "C++",
  "C#",
  "Go",
  "PHP",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "REST APIs",
  "GraphQL",
  "Git",
  "Docker",
  "Kubernetes",
  "Linux",
  "AWS",
  "Google Cloud",
  // Data & Analytics
  "Excel",
  "Google Sheets",
  "Power BI",
  "Tableau",
  "Data Analysis",
  "Data Visualization",
  "Pandas",
  "NumPy",
  "Scikit-learn",
  "TensorFlow",
  "Machine Learning",
  "Statistical Analysis",
  "R",
  "SPSS",
  "MATLAB",
  // Design, Video & Creative
  "Figma",
  "UI/UX Design",
  "Wireframing",
  "Prototyping",
  "Graphic Design",
  "Canva",
  "Adobe Photoshop",
  "Adobe Illustrator",
  "Adobe Premiere Pro",
  "Adobe After Effects",
  "DaVinci Resolve",
  "CapCut",
  "Video Editing",
  "Motion Graphics",
  "Color Grading",
  "Audio Editing & Sound Design",
  "Storytelling",
  // Business, Marketing & Operations
  "Project Management",
  "Agile & Scrum",
  "Product Management",
  "Business Analysis",
  "Financial Modeling",
  "Accounting",
  "Bookkeeping",
  "QuickBooks",
  "Digital Marketing",
  "Social Media Marketing",
  "Content Creation",
  "Copywriting",
  "SEO",
  "Google Analytics",
  "Customer Support",
  "Sales & Outreach",
  // Research, Engineering & Core
  "Academic Writing",
  "Research & Literature Review",
  "Grant Writing",
  "Report Writing",
  "AutoCAD",
  "SolidWorks",
  "Public Speaking",
  "Presentation Skills",
  "Team Leadership",
  "Problem Solving",
  "English",
  "Amharic",
];

export const LOCATION_SUGGESTIONS: readonly string[] = [
  "Remote",
  "Remote (Worldwide)",
  "Hybrid",
  "Addis Ababa, Ethiopia",
  "Adama, Ethiopia",
  "Bahir Dar, Ethiopia",
  "Hawassa, Ethiopia",
  "Nairobi, Kenya",
  "Kigali, Rwanda",
  "Cairo, Egypt",
  "Lagos, Nigeria",
  "Johannesburg, South Africa",
  "London, United Kingdom",
  "Berlin, Germany",
  "Amsterdam, Netherlands",
  "Paris, France",
  "Toronto, Canada",
  "New York, USA",
  "San Francisco, USA",
  "Dubai, UAE",
];

export const EDUCATION_LEVEL_SUGGESTIONS: readonly string[] = [
  "Undergraduate",
  "Recent Graduate",
  "Graduate",
  "Master's Student",
  "PhD / Doctoral",
  "Diploma / Certificate",
  "Bootcamp / Self-Taught",
];

/**
 * Optimal string alignment (Damerau-Levenshtein) distance so adjacent
 * transpositions like "pyhton" -> "python" cost 1 edit instead of 2.
 */
function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

export interface MatchSuggestionsOptions {
  exclude?: readonly string[];
  limit?: number;
  showOnEmpty?: boolean;
}

/**
 * Ranks suggestions by prefix match, word-prefix match, substring match, and
 * typo-tolerant Damerau-Levenshtein distance (e.g. "pyhton" -> "Python").
 */
export function matchSuggestions(
  query: string,
  catalog: readonly string[],
  options: MatchSuggestionsOptions = {}
): string[] {
  const { exclude = [], limit = 6, showOnEmpty = false } = options;
  const excludedSet = new Set(exclude.map((item) => item.trim().toLowerCase()));
  const available = catalog.filter(
    (item) => !excludedSet.has(item.toLowerCase())
  );

  const q = query.trim().toLowerCase();
  if (!q) {
    return showOnEmpty ? available.slice(0, limit) : [];
  }

  const maxEdits = q.length <= 2 ? 0 : q.length <= 5 ? 1 : 2;
  const scored: Array<{ item: string; score: number }> = [];

  for (const item of available) {
    const lower = item.toLowerCase();
    if (lower === q) {
      scored.push({ item, score: 0 });
      continue;
    }
    if (lower.startsWith(q)) {
      scored.push({ item, score: 10 + lower.length * 0.01 });
      continue;
    }

    const words = lower.split(/[\s/&,-]+/).filter(Boolean);
    if (words.some((w) => w.startsWith(q))) {
      scored.push({ item, score: 20 + lower.length * 0.01 });
      continue;
    }

    if (lower.includes(q)) {
      scored.push({ item, score: 30 + lower.length * 0.01 });
      continue;
    }

    if (maxEdits > 0) {
      let bestDist = damerauLevenshtein(q, lower);
      for (const word of words) {
        if (Math.abs(word.length - q.length) <= maxEdits) {
          bestDist = Math.min(bestDist, damerauLevenshtein(q, word));
        }
        // Also compare against word prefix of same length for partial typos like "pytho" / "pyhto"
        if (word.length >= q.length && q.length >= 4) {
          bestDist = Math.min(
            bestDist,
            damerauLevenshtein(q, word.slice(0, q.length))
          );
        }
      }
      if (bestDist <= maxEdits) {
        scored.push({ item, score: 40 + bestDist * 5 + lower.length * 0.01 });
      }
    }
  }

  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, limit).map((entry) => entry.item);
}
