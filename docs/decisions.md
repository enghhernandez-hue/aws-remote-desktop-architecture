# Engineering decisions

[Architecture overview](../README.md) · [Offline policy example](../demo.mts) · [Tests](../demo.test.mts)

## 1. Separate identity from the selected tenant

An MSP is a tenant. Its customers can each own several properties. A technician can belong to multiple MSPs with different responsibilities. A selected organization ID expresses intent. The API verifies membership before using it as database context.

The proposed browser session keeps provider tokens in the BFF. The API validates the access token against the configured issuer and signing keys, resolves the person by issuer and subject, and looks up the current membership. An unavailable identity provider and an invalid token need different operational responses.

**Check.** Switch an account between two MSPs on the same pooled connection. Repeat after a rollback and after revoking one membership. A stale context must never make the previous tenant visible.

## 2. Put each access decision at the right layer

PostgreSQL row-level security (RLS) restricts organization rows using transaction-local context. Application roles have no RLS bypass privilege. The application is responsible for setting the correct context and narrowing access within the MSP. Scope filters run before searches, counts and pagination.

For the technician in the example, an active assignment must cover both the target building and the requested action. The MSP must also have the remote support module enabled. A ticket assignment alone cannot establish either condition.

**Check.** Mix visible and hidden properties in one page. Compare direct reads, filtered lists and cursors for a hidden workstation and a nonexistent one. Recheck the same rules for exports and attachments.

## 3. Bind approval to a specific request

An attended session request identifies the actor, tenant, target and requested capability. The proposed adapter checks authorization again before opening a session. Approving a desktop must never implicitly authorize a terminal or a file transfer. The offline model stops at the approval boundary.

Evaluate MeshCentral behind an adapter using isolated lab devices. Validate tenant separation, session expiry, revocation, provider error handling and licensing before choosing it. A pending request that expires must remain closed. Revoking a live connection needs an explicit provider-side termination test.

**Check.** Reproduce the two-minute approval delay in the README. Then revoke an assignment during a live lab session and measure how long the provider takes to disconnect it.

## 4. Keep device identity independent of the host

Each logical gateway belongs to one property. The target database constraint matches the tenant, property and gateway identifiers together. Devices awaiting enrollment can have no gateway. A shared computer could host several logical gateways for one customer after host isolation and inventory checks.

The proposed AWS ingestion path uses a separate X.509 identity per gateway, scoped IoT Core policies and an SQS queue. The worker resolves the authenticated gateway before routing an event. A reusable camera label is insufficient to identify replaced hardware.

**Check.** Revoke one gateway credential and verify that the other buildings keep reporting. Then stop the shared host. These failures have different scopes and need different incident handling.

## 5. Preserve audit evidence across failures

Record successful business changes and their audit events in one database transaction. After a denial, release the first connection before attempting a separate audit write. A failed audit write cannot turn the denial into an approval. A connection loss during commit may leave the result unknown. Reconcile by a trusted request identifier before considering another write.

Keep tokens, credentials and free-form request bodies out of audit events. Use separate identifiers for correlating a request, deduplicating a creation and checking a resource version. Each answers a different question.

**Check.** Run concurrent denials with a one-connection pool, interrupt a commit and inspect the resulting records. Test duplicate creation attempts separately from conflicting edits using an idempotency key and a conditional version check.

## 6. Rehearse the pilot and rollback

1. **Identity.** Test a lab Cognito user pool with MFA, key rotation, token expiry and revoked memberships. Keep the issuer mapping explicit during cutover.
2. **Data.** Restore a synthetic backup to a private RDS instance. Verify engine compatibility, grants, RLS, connection reuse and recovery times. Compare row counts and application-visible results.
3. **Runtime.** Provision the pilot through reviewed Terraform changes. Use IAM roles, Secrets Manager or Parameter Store, and KMS for the corresponding AWS resource access and key management. Measure latency and memory on Graviton before sizing the host.
4. **Operations.** Monitor application errors and queue age in CloudWatch. Use CloudTrail for AWS account activity. Keep application audit records separate and evaluate S3 Object Lock after defining retention requirements.
5. **Rollback.** Stop new writes, drain or reconcile queued work, verify the last consistent recovery point and account for writes made after it. Rehearse restoration before switching traffic. Reverting application code alone cannot reverse a database migration.

The pilot remains a proposal. This portfolio contains no deployment automation, live endpoints or production data.
