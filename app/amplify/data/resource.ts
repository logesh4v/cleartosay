import { type ClientSchema, a, defineData } from "@aws-amplify/backend";

// ClearToSay data layer (Amplify Gen 2 / TypeScript).
//
// TEAM BOUNDARY. Every tenant row carries `orgId`. Access is granted with
// `allow.groupsDefinedIn("orgId")`: a signed-in user reaches a row only when
// their Cognito groups include that row's orgId, so a user of team B can
// neither read nor write team A's rows. This is the Amplify-native expression
// of the spec's row-level security keyed by team (DECISION-GENERIC.md section
// 9). The same boundary is enforced in app code and unit-tested offline by the
// team-scoped store in ../../src/teamStore.ts (test/teamBoundary.test.ts), so
// the rule is exercised without a deploy.
//
// GAP vs spec (recorded in APP-BUILD-1.md): the spec's target store is Postgres
// + pgvector with a memberships table and SQL RLS, and a `source_passages`
// vector column for retrieval. pgvector is not available in local Amplify Data
// (DynamoDB), so this schema uses org=Cognito-group scoping and drops the
// vector column; retrieval falls back to the verifier's exact slot match, which
// needs no embeddings.

const schema = a
  .schema({
    // A team. feedPublic gates the public no-sign-in demo feed.
    Org: a
      .model({
        orgId: a.string().required(),
        name: a.string().required(),
        slug: a.string(),
        feedPublic: a.boolean().default(false),
      })
      .authorization((allow) => [allow.groupsDefinedIn("orgId")]),

    // A user's role inside one team. Roles: owner, admin, approver, author.
    Membership: a
      .model({
        orgId: a.string().required(),
        userId: a.string().required(),
        role: a.enum(["owner", "admin", "approver", "author"]),
      })
      .authorization((allow) => [allow.groupsDefinedIn("orgId")]),

    // An approved source. Immutable after approval (a new capture is a new row).
    // `lifecycle` carries the admin's "this is a correction" flag, which the
    // verifier reads as SourceInput.lifecycle. `supersedes` names source ids
    // this correction replaces.
    Source: a
      .model({
        orgId: a.string().required(),
        eventId: a.string().required(),
        title: a.string(),
        sourceClass: a.string(), // "venue", "registration page", "changelog" ...
        text: a.string().required(),
        sha256: a.string(),
        publishedAt: a.string(),
        approvedBy: a.string(),
        approvedAt: a.string(), // ISO; the verifier's newer-wins timestamp
        lifecycle: a.enum(["active", "correction"]),
        supersedes: a.string().array(),
        approved: a.boolean().default(false), // author-submitted sources wait for an approver
      })
      .authorization((allow) => [allow.groupsDefinedIn("orgId")]),

    // A named entity and the admin's proper-name / ordinary-word and
    // singular/plural settings the verifier needs:
    //  - proper === true  -> the name becomes a declared alias (policy.aliases
    //    + policy.properForms), so the verifier treats it as one proper entity;
    //    proper === false  -> an ordinary word, left to the verifier's generic
    //    subject handling (not added to aliases).
    //  - number ("sg"|"pl") -> policy.entityNumber[canonical], the only source
    //    of grammatical number for a name the closed noun table does not list
    //    (verifier REDTEAM29 / finite agreement).
    Entity: a
      .model({
        orgId: a.string().required(),
        policyVersion: a.integer(),
        canonical: a.string().required(), // canonical id, e.g. "community hub"
        writtenForm: a.string(), // the one proper written form, e.g. "Community Hub"
        aliases: a.string().array(),
        proper: a.boolean().default(true),
        number: a.enum(["sg", "pl"]),
        sourceId: a.string(), // the approved source sentence that names it
      })
      .authorization((allow) => [allow.groupsDefinedIn("orgId")]),

    // A frozen compiled policy version. rulesJson is the compiled typed rules.
    PolicyVersion: a
      .model({
        orgId: a.string().required(),
        version: a.integer().required(),
        sourceText: a.string(),
        rulesJson: a.json(),
        aliasesJson: a.json(), // the resolved verifier Policy (aliases, orgWide, entityNumber ...)
        lintJson: a.json(),
        approvedBy: a.string(),
        frozenAt: a.string(),
      })
      .authorization((allow) => [allow.groupsDefinedIn("orgId")]),

    // An author's draft. The author reads and writes their own; the team reads.
    Draft: a
      .model({
        orgId: a.string().required(),
        eventId: a.string().required(),
        authorId: a.string(),
        text: a.string().required(),
        textSha256: a.string(),
        policyVersion: a.integer(),
      })
      .authorization((allow) => [
        allow.groupsDefinedIn("orgId"),
        allow.owner(),
      ]),

    // One immutable decision per check. verdict + the result card payload.
    Decision: a
      .model({
        orgId: a.string().required(),
        draftId: a.string(),
        verdict: a.enum(["CLEAR", "HOLD"]),
        ruleId: a.string(),
        reasonText: a.string(),
        resultJson: a.json(), // the full screen view model (facts/source lines/mismatch)
        verifierVersion: a.string(),
        createdAt: a.string(),
      })
      .authorization((allow) => [allow.groupsDefinedIn("orgId")]),

    // A publish attempt. `gatewayState` is the Gateway's own result and is never
    // written as a fake success by this app (the Publish seam is stubbed; see
    // ../../src/publishPort.ts). Present so the schema is complete for wiring.
    PublishAttempt: a
      .model({
        orgId: a.string().required(),
        decisionId: a.string(),
        channel: a.string(),
        gatewayState: a.enum(["not_wired", "allow", "deny", "error"]),
        receiptId: a.string(),
        at: a.string(),
      })
      .authorization((allow) => [allow.groupsDefinedIn("orgId")]),
  });
// The public no-sign-in demo feed (the Gate-1 AI scorer path) reads only public
// rows; at deploy time a guest (identityPool) read rule is added to the feed
// models. Kept out of this definition so the local build needs no guest role.

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
  },
});
