import "server-only";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

/**
 * Lets a GitHub Actions workflow call the Claude helper API without a shared
 * secret. The workflow asks GitHub for an OIDC token (`permissions: id-token:
 * write`) with this audience; Fitproof checks GitHub's signature and that the
 * token comes from a claude-fitproof.yml, claude-resume.yml or job-hunt.yml
 * workflow on the main branch of a repository owned by CLAUDE_HELPER_GITHUB_OWNER. That way
 * another repository that already holds a Claude login (e.g. one running
 * claude-seo) can reword resumes too.
 */
export const HELPER_AUDIENCE = "fitproof-claude-helper";
const ISSUER = "https://token.actions.githubusercontent.com";
const WORKFLOW_REF = /^[^/]+\/[^/]+\/\.github\/workflows\/(claude-fitproof|claude-resume|job-hunt)\.yml@refs\/heads\/main$/;
// A pull request from a fork cannot get a token for this repo's secrets, but its events are refused anyway.
const EVENTS = new Set(["schedule", "workflow_dispatch", "repository_dispatch"]);

let githubKeys: JWTVerifyGetKey | undefined;

export async function githubWorkflowAuthorized(token: string, owner: string, keys?: JWTVerifyGetKey): Promise<boolean> {
  try {
    githubKeys ??= createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks`));
    const { payload } = await jwtVerify(token, keys ?? githubKeys, { issuer: ISSUER, audience: HELPER_AUDIENCE });
    return (
      typeof payload.repository_owner === "string" &&
      payload.repository_owner.toLowerCase() === owner.toLowerCase() &&
      typeof payload.workflow_ref === "string" &&
      payload.workflow_ref.toLowerCase().startsWith(`${owner.toLowerCase()}/`) &&
      WORKFLOW_REF.test(payload.workflow_ref) &&
      EVENTS.has(String(payload.event_name))
    );
  } catch {
    return false;
  }
}
