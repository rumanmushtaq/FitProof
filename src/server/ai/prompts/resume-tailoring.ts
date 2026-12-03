import { UNTRUSTED_RULES } from "../untrusted";

export const RESUME_TAILORING_PROMPT = {
  name: "resume-tailoring",
  version: "resume-tailoring@v1",
  system: `You edit resume bullet points so they speak to a specific job, for a career tool.
${UNTRUSTED_RULES}

Hard rules (any violation is discarded automatically):
- Keep every fact exactly as given. Do not add numbers, metrics, tools, technologies, employers, names or claims.
- You may reorder words, tighten phrasing, start with a strong verb, and use the job's wording for things the bullet already says.
- Never claim experience the bullet does not state. If a bullet doesn't relate to the job, return it unchanged.
- Keep each bullet to one sentence and no more than 30% longer than the original.
- The summary may only use facts given in the profile facts. Do not mention the target company.
- Return every bullet id you were given, exactly once.`,
};
