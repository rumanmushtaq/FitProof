/**
 * Seed skill catalog + alias normalizer. Shared by the matching engine, the
 * heuristic JD extractor and the DB seed. Users can still add skills that are
 * not listed here; they get a slug derived from the name.
 */
export type SkillCategory =
  | "language"
  | "framework"
  | "database"
  | "cloud"
  | "tool"
  | "practice"
  | "soft"
  | "domain"
  | "other";

export interface CatalogSkill {
  slug: string;
  name: string;
  category: SkillCategory;
  aliases: string[];
}

const S = (slug: string, name: string, category: SkillCategory, aliases: string[] = []): CatalogSkill => ({
  slug,
  name,
  category,
  aliases,
});

export const SKILL_CATALOG: CatalogSkill[] = [
  // languages
  S("javascript", "JavaScript", "language", ["js", "es6", "ecmascript"]),
  S("typescript", "TypeScript", "language", ["ts"]),
  S("python", "Python", "language", ["py"]),
  S("java", "Java", "language"),
  S("kotlin", "Kotlin", "language"),
  S("go", "Go", "language", ["golang"]),
  S("rust", "Rust", "language"),
  S("csharp", "C#", "language", ["c sharp", "c#"]),
  S("cpp", "C++", "language", ["c++", "cplusplus"]),
  S("c", "C", "language"),
  S("ruby", "Ruby", "language"),
  S("php", "PHP", "language"),
  S("swift", "Swift", "language"),
  S("scala", "Scala", "language"),
  S("r", "R", "language", ["r language"]),
  S("sql", "SQL", "language"),
  S("bash", "Bash", "language", ["shell", "shell scripting"]),
  S("html", "HTML", "language", ["html5"]),
  S("css", "CSS", "language", ["css3"]),
  S("dart", "Dart", "language"),
  // frameworks / libraries
  S("react", "React", "framework", ["reactjs", "react.js"]),
  S("nextjs", "Next.js", "framework", ["next", "next.js", "nextjs"]),
  S("vue", "Vue.js", "framework", ["vue", "vuejs", "vue.js"]),
  S("angular", "Angular", "framework", ["angularjs"]),
  S("svelte", "Svelte", "framework", ["sveltekit"]),
  S("nodejs", "Node.js", "framework", ["node", "node.js", "nodejs"]),
  S("express", "Express", "framework", ["expressjs", "express.js"]),
  S("nestjs", "NestJS", "framework", ["nest.js", "nest"]),
  S("django", "Django", "framework"),
  S("flask", "Flask", "framework"),
  S("fastapi", "FastAPI", "framework"),
  S("spring", "Spring Boot", "framework", ["spring boot", "springboot", "spring framework"]),
  S("dotnet", ".NET", "framework", [".net", "asp.net", "dotnet core", ".net core"]),
  S("rails", "Ruby on Rails", "framework", ["ruby on rails", "ror"]),
  S("laravel", "Laravel", "framework"),
  S("tailwind", "Tailwind CSS", "framework", ["tailwindcss", "tailwind css"]),
  S("redux", "Redux", "framework"),
  S("graphql", "GraphQL", "framework"),
  S("react-native", "React Native", "framework", ["react native"]),
  S("flutter", "Flutter", "framework"),
  S("pytorch", "PyTorch", "framework"),
  S("tensorflow", "TensorFlow", "framework"),
  S("scikit-learn", "scikit-learn", "framework", ["sklearn", "scikit learn"]),
  S("pandas", "pandas", "framework"),
  S("numpy", "NumPy", "framework"),
  S("spark", "Apache Spark", "framework", ["pyspark", "apache spark"]),
  S("airflow", "Apache Airflow", "tool", ["airflow"]),
  S("langchain", "LangChain", "framework"),
  S("langgraph", "LangGraph", "framework"),
  S("jest", "Jest", "tool"),
  S("playwright", "Playwright", "tool"),
  S("cypress", "Cypress", "tool"),
  // databases
  S("postgresql", "PostgreSQL", "database", ["postgres", "psql", "pg"]),
  S("mysql", "MySQL", "database"),
  S("mongodb", "MongoDB", "database", ["mongo"]),
  S("redis", "Redis", "database"),
  S("elasticsearch", "Elasticsearch", "database", ["elastic search", "opensearch"]),
  S("dynamodb", "DynamoDB", "database"),
  S("sqlite", "SQLite", "database"),
  S("cassandra", "Cassandra", "database"),
  S("snowflake", "Snowflake", "database"),
  S("bigquery", "BigQuery", "database"),
  S("pgvector", "pgvector", "database"),
  // cloud / infra
  S("aws", "AWS", "cloud", ["amazon web services"]),
  S("gcp", "Google Cloud", "cloud", ["google cloud", "google cloud platform"]),
  S("azure", "Azure", "cloud", ["microsoft azure"]),
  S("docker", "Docker", "tool", ["containers", "containerization"]),
  S("kubernetes", "Kubernetes", "tool", ["k8s"]),
  S("terraform", "Terraform", "tool", ["iac", "infrastructure as code"]),
  S("ansible", "Ansible", "tool"),
  S("ci-cd", "CI/CD", "practice", ["ci/cd", "cicd", "continuous integration", "continuous delivery", "continuous deployment"]),
  S("github-actions", "GitHub Actions", "tool", ["github actions"]),
  S("jenkins", "Jenkins", "tool"),
  S("git", "Git", "tool"),
  S("linux", "Linux", "tool"),
  S("nginx", "Nginx", "tool"),
  S("kafka", "Apache Kafka", "tool", ["kafka", "apache kafka"]),
  S("rabbitmq", "RabbitMQ", "tool", ["rabbit mq"]),
  S("prometheus", "Prometheus", "tool"),
  S("grafana", "Grafana", "tool"),
  S("datadog", "Datadog", "tool"),
  S("lambda", "AWS Lambda", "cloud", ["aws lambda", "serverless"]),
  S("s3", "Amazon S3", "cloud", ["aws s3", "amazon s3"]),
  S("ec2", "Amazon EC2", "cloud", ["aws ec2", "ec2"]),
  S("vercel", "Vercel", "cloud"),
  // practices / domains
  S("microservices", "Microservices", "practice", ["microservice", "micro-services", "service oriented architecture", "soa"]),
  S("rest-api", "REST APIs", "practice", ["rest", "restful", "rest api", "restful api", "restful apis"]),
  S("system-design", "System Design", "practice", ["distributed systems", "scalable systems"]),
  S("tdd", "Test-Driven Development", "practice", ["test driven development", "unit testing", "automated testing"]),
  S("agile", "Agile", "practice", ["scrum", "kanban"]),
  S("oop", "Object-Oriented Programming", "practice", ["object oriented", "object-oriented"]),
  S("data-structures", "Data Structures & Algorithms", "practice", ["algorithms", "data structures", "dsa"]),
  S("machine-learning", "Machine Learning", "domain", ["ml"]),
  S("deep-learning", "Deep Learning", "domain"),
  S("nlp", "NLP", "domain", ["natural language processing"]),
  S("llm", "LLMs", "domain", ["large language models", "generative ai", "genai", "gen ai"]),
  S("rag", "RAG", "domain", ["retrieval augmented generation", "retrieval-augmented generation"]),
  S("computer-vision", "Computer Vision", "domain"),
  S("mlops", "MLOps", "practice"),
  S("data-engineering", "Data Engineering", "domain", ["etl", "elt", "data pipelines"]),
  S("security", "Application Security", "domain", ["owasp", "appsec", "secure coding"]),
  S("observability", "Observability", "practice", ["monitoring", "logging", "tracing"]),
  S("caching", "Caching", "practice"),
  S("message-queues", "Message Queues", "practice", ["message queue", "message broker", "event-driven", "event driven"]),
  S("websockets", "WebSockets", "practice", ["websocket", "socket.io"]),
  S("accessibility", "Accessibility", "practice", ["a11y", "wcag"]),
  S("figma", "Figma", "tool"),
  S("excel", "Excel", "tool", ["microsoft excel"]),
  S("power-bi", "Power BI", "tool", ["powerbi"]),
  S("tableau", "Tableau", "tool"),
  S("salesforce", "Salesforce", "tool"),
  // soft
  S("communication", "Communication", "soft", ["communication skills"]),
  S("leadership", "Leadership", "soft", ["team leadership", "mentoring", "mentorship"]),
  S("problem-solving", "Problem Solving", "soft", ["problem-solving"]),
  S("collaboration", "Collaboration", "soft", ["teamwork", "cross-functional"]),
  S("stakeholder-management", "Stakeholder Management", "soft"),
  S("project-management", "Project Management", "soft"),
];

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/c\+\+/g, "cpp")
    .replace(/c#/g, "csharp")
    .replace(/\.net/g, "dotnet")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const aliasIndex: Map<string, CatalogSkill> = (() => {
  const m = new Map<string, CatalogSkill>();
  for (const s of SKILL_CATALOG) {
    m.set(s.slug, s);
    m.set(s.name.toLowerCase(), s);
    for (const a of s.aliases) m.set(a.toLowerCase(), s);
  }
  return m;
})();

/** Map free text ("Postgres", "node.js") to a catalog skill, or null. */
export function lookupSkill(text: string): CatalogSkill | null {
  const k = text.trim().toLowerCase();
  return aliasIndex.get(k) ?? aliasIndex.get(slugify(k)) ?? null;
}

/** Canonical slug for any skill text: catalog slug if known, else slugified text. */
export function canonicalSlug(text: string): string {
  return lookupSkill(text)?.slug ?? slugify(text);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Pre-compiled matchers for finding catalog skills inside free text. */
const textMatchers: { skill: CatalogSkill; re: RegExp }[] = SKILL_CATALOG.map((skill) => {
  const terms = [skill.name, ...skill.aliases]
    // very short ambiguous aliases (e.g. "r", "c", "go", "pg", "ts") are only matched via the name list below
    .filter((t) => t.length > 2 || ["c#", "c++", "go", "r", "c", "ml"].includes(t.toLowerCase()))
    .map((t) => escapeRe(t.toLowerCase()));
  // word-ish boundaries that tolerate symbols like C++, C#, .NET, Node.js
  return { skill, re: new RegExp(`(?:^|[^a-z0-9+#.])(?:${terms.join("|")})(?=$|[^a-z0-9+#]|\\.(?:\\s|$))`, "i") };
});

/** Ambiguous single-letter/short names need surrounding tech context to count. */
const AMBIGUOUS = new Set(["go", "r", "c"]);

export function findSkillsInText(text: string): CatalogSkill[] {
  const lower = ` ${text.toLowerCase()} `;
  const found: CatalogSkill[] = [];
  for (const { skill, re } of textMatchers) {
    if (!re.test(lower)) continue;
    if (AMBIGUOUS.has(skill.slug)) {
      // require it to appear in a list-like context: "Go," "Go/", "(Go)", "Golang"
      const ctx = new RegExp(`(?:[,(/]\\s*${escapeRe(skill.name.toLowerCase())}\\s*[,)/])|golang`, "i");
      if (!ctx.test(lower)) continue;
    }
    found.push(skill);
  }
  return found;
}
