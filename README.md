# AWS Remote Desktop Architecture

**A systems design case study in multi-tenant remote support, property-level authorization, and audit logging.**

Ana works for a managed service provider (MSP). One hotel operator hires the MSP to support North Tower and South Tower. Ana has a desktop assignment for North Tower until noon. At 11:59 she asks to connect to a workstation. The supervisor reviews the request at 12:01. Should the connection open?

The design requires a fresh access check before the session opens. Ana's assignment has expired. The supervisor's approval cannot extend it. A workstation in South Tower must also stay hidden, even though the two buildings share a customer and an MSP.

[Run the example](#run-the-example) · [Design decisions](docs/decisions.md) · [Acceptance tests](demo.test.mts) · [AWS pilot](#deployment-design-and-migration-path)

## System design

~~~mermaid
flowchart TD
    A["Technician console"] --> B["Server-side session"]
    B --> C["Fastify API"]
    C --> D{"Verified identity and active MSP membership?"}
    D -->|No| X["Reject request"]
    D -->|Yes| E["Load device under PostgreSQL row-level security"]
    E --> F{"Visible at this property?"}
    F -->|No| H["Hide resource"]
    F -->|Yes| G{"Remote module and desktop permission?"}
    G -->|No| X
    G -->|Yes| I["Request attended access"]
    I --> J{"Approved and still authorized?"}
    J -->|No| X
    J -->|Yes| K["Record authorization and issue a short-lived grant"]
    K --> L["Remote provider adapter"]
    X -.-> M["Independent denial audit"]
    H -.-> M
~~~

**Scope.** The diagram shows the target workflow for an attended desktop session. The local backend covers identity checks, client and property APIs, access policies and auditing. The web console, live remote sessions and AWS deployment are design targets. This public example runs only the assignment and permission checks in memory. It never opens a connection.

| Layer | Design choice | What can go wrong |
|---|---|---|
| Identity | Map a verified issuer and subject to an active user | Two providers issue the same subject identifier |
| Tenant | Check membership before setting transaction-local context | A pooled connection carries the previous MSP's context |
| Property | Filter by the technician's active assignments before pagination | A list exposes another building even when detail access is blocked |
| Capability | Check the subscription, role and requested capability separately | Desktop access silently grants terminal or file transfer rights |
| Approval | Recheck scope and expiry when a request is approved | An expired assignment survives in a pending request |
| Audit | Commit a successful change with its event and record a denial separately | Rolling back the rejected operation erases its evidence |

## Run the example

Use Node.js 24.24 or later from the repository root. Node runs the TypeScript files directly. No package installation, credentials, network access or cloud account is required.

~~~sh
node demo.mts
node --test demo.test.mts
~~~

Expected output from [the example](demo.mts):

~~~text
north-pc approval-required
south-pc hidden
ridge-pc hidden
missing-pc hidden
north-pc at expiry hidden
~~~

The first two workstations belong to the same MSP. The third belongs to another MSP that happens to use the same local property identifier. The last line advances a synthetic clock to the exact instant Ana's assignment expires.

## What the tests establish

Eight tests cover the approval boundary, hidden devices, tenant and technician identity, membership and revocation, expiry, module availability and permissions split across buildings. Try moving the desktop permission to South Tower while leaving the session request permission in North Tower. Neither building should gain both capabilities.

The example trusts its fixtures and assumes one active assignment per technician and property. It does not authenticate users, execute SQL, persist audit events or contact a remote desktop provider. The [decision record](docs/decisions.md) describes how to test those boundaries separately.

## Technology choices

| Area | Local foundation | Planned extension |
|---|---|---|
| Application | TypeScript, Node.js, Fastify, Zod and OpenAPI | Next.js and React with a backend for frontend (BFF), Tailwind CSS and shadcn/ui |
| Identity | Keycloak, OpenID Connect, JWT verification with jose | Amazon Cognito with MFA and server-side sessions |
| Data | PostgreSQL 18, Drizzle ORM, SQL migrations and forced row-level security | Amazon RDS for PostgreSQL and private S3 storage |
| Device operations | Property and inventory model | Per-property gateway identities, event ingestion and a pg-boss worker |
| Remote support | Policy checks and a simulated request in this repository | Provider adapter with MeshCentral under evaluation |
| Engineering | pnpm, Turborepo, Docker Compose, Vitest and Biome | Playwright browser scenarios and Terraform for the pilot |

## Deployment design and migration path

The proposed pilot separates the interactive request path from device telemetry. A gateway reports device state. It has no authority to approve a technician's desktop session.

~~~mermaid
flowchart TB
    Browser["Browser"] -->|HTTPS| Web
    subgraph Compute["EC2 Graviton pilot"]
        Web["Caddy and Next.js BFF"] --> API["Fastify API"]
        Worker["Background worker"]
    end
    Web <-->|OIDC| IdP["Amazon Cognito"]
    API --> DB[("Private RDS for PostgreSQL")]
    API --> Files["Private S3 objects"]
    Edge["Property gateway"] -->|Mutual TLS| IoT["AWS IoT Core"]
    IoT -->|Rule| Queue["Amazon SQS"]
    Queue --> Worker
    Worker --> DB
    API -.-> Logs["CloudWatch"]
    Worker -.-> Logs
~~~

The initial cost model uses one compute host and a single-AZ database. Both can interrupt service. Before a pilot, test recovery, verify identity and policy behavior with real provider tokens, and measure queue delays during a reconnect burst. [Migration and rollback](docs/decisions.md#6-rehearse-the-pilot-and-rollback) describes the release checks.
