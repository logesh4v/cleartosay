import { defineAuth } from "@aws-amplify/backend";

// ClearToSay sign-in. Email + password, verified by email. Each team is a
// Cognito group named by its org id (orgId), and a user's group membership is
// what the Data layer uses to scope every row to that team (see
// ../data/resource.ts allow.groupsDefinedIn("orgId")). Roles inside a team
// (owner, admin, approver, author) are modelled as the Membership row in Data,
// because custom auth claims are still "researching" on the Amplify roadmap
// (DECISION-GENERIC.md section 9 / TECH-FACTS s1).
//
// NOT deployed by this build item. Deploying this backend needs the Amplify
// Gen 2 toolchain installed (see APP-BUILD-1.md "Deploy steps for later").
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  // Team membership drives data access; see the group-scoped rules in Data.
  groups: ["platformAdmin"],
});
