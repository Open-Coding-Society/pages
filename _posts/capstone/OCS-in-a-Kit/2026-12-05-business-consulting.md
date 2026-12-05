---
layout: post
title: "OCS Business and Education: From Incubation to Independence"
description: "Proposed consulting roadmap, hosting costs, and independent operation for organizations."
permalink: /capstone/ocs-in-a-kit/business-path/
hide: true
---

## Purpose and status

This **proposed** journey is a win-win: students learn by solving real problems,
while clients gain enterprise full-stack assets they can own and operate.
Clients can choose a website or continue toward a Business or Education
application; these derivatives and their automation are still in development.
The [OCS-in-a-Kit capstone]({{ '/capstone/ocs-in-a-kit/#business-comparison' | relative_url }})
summarizes the journey, and the [construction guide]({{ '/capstone/ocs-in-a-kit/construction/' | relative_url }})
describes the planned technology.

## The proposed 16-week path

{% include ocs-in-a-kit/technical-roadmap.svg theme=true %}

| Stage | Student and customer work | Decision or outcome |
|---|---|---|
| Weeks 1–4: Website | Define the audience and content; build and review a branded static site, navigation, and launch basics. | The organization may finish with Website and take over the site. |
| Weeks 5–8: Design | If continuing, define the Business or Education problem, users, data, services, and operating costs. | Agree on an achievable full-stack scope. |
| Weeks 9–12: Develop | Build selected frontend, backend, and data features; test with the organization. | Students gain full-stack experience; the organization gains application assets. |
| Weeks 13–16: Handoff | Validate the solution, document setup and operation, and transfer agreed access and responsibilities. | The organization has a path to operating its own application and services. |

These are planning milestones, not guaranteed deliverables. Scope, access,
supervision, timeline, and acceptance criteria require mutual agreement.

### Returning projects and maintenance

Organizations can request renewed student engagements or arrange paid intern
support as they transition to independent operation.

- **Returning projects:** Request up to **16 weeks of free work per year** for
  educational challenges such as relational data, machine learning, analytics,
  or AI. Approval, student availability, and a new scope are required; free
  development does not promise continuous maintenance or production support.
- **Intern options:** OCS intends to offer a choice of available consultants,
  with skills, availability, and proposed rates; the pool may renew each school
  year. Share individual profiles only with the person's consent.
- **Illustrative cost:** As of December 5, 2026, approximately **$25/hour** for a
  proposed minimum of **8–12 hours per month** is **$200–$300** for that month,
  not a final quote. Support can be a one-time engagement or recur for an agreed
  period.
- **Readiness and terms:** Interns are intended to have the equivalent of two
  years of high-school computer science and relevant full-stack skills; assess
  each person's readiness. Availability is not guaranteed, and terms,
  supervision, access, and responsibilities must be agreed before work begins.

## What does the complete service cost?

{% include ocs-in-a-kit/cost-roadmap.svg theme=true %}

These **illustrative USD estimates** are not AWS quotes or guaranteed prices.
Choose one scenario; do not add the scenario totals together.

| Example deployment | Included assumptions | Estimated infrastructure |
|---|---|---|
| Static website | Eligible free static host; optional domain budgeted separately | **$0/month** hosting |
| Simple application | One [EC2](https://aws.amazon.com/ec2/pricing/) server running Flask and a small SQLite database | **~$20/month** |
| Application with managed database | The same server plus [RDS](https://aws.amazon.com/rds/pricing/) | **~$45/month** ($20 + $25) |
| Application with database and media | The same server and RDS plus [S3](https://aws.amazon.com/s3/pricing/) media storage | **~$55/month** ($20 + $25 + $10) |

- **Database backups:** SQLite needs its own backup and recovery plan. RDS can
  provide automated backups and point-in-time recovery when configured; the
  assumed $25 may not cover storage, retained backups, or high availability.
- **Media storage:** S3 costs vary with storage, requests, and transfer; events
  and media do not automatically require S3.
- **Domain and support:** An optional domain might cost **~$10/year**. The $55
  infrastructure example plus intern support is **$255–$355** for one month,
  excluding the domain and other expenses; infrastructure costs continue after
  support ends.
- **Actual pricing:** Compute, storage, transfer, email, taxes, and support vary
  by deployment. Use the
  [AWS Pricing Calculator](https://calculator.aws/#/createCalculator/ec2-enhancement)
  and verify backup and recovery; see the
  [capstone comparison]({{ '/capstone/ocs-in-a-kit/#business-comparison' | relative_url }})
  for platform starting prices.
- **Hosting policy:** [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
  is only an option when its usage policies permit the site; choose another
  host for commercial transactions or SaaS.

## Who operates each part?

WordPress means **self-hosted WordPress.org**. OCS responsibilities are
proposals; agree on the scope and operator before relying on a service.

| Responsibility | Squarespace | WordPress.org | OCS: Self or Plus |
|---|---|---|---|
| Development | Customer configures or hires an expert | Customer or developer | Student collaboration when approved; later work by agreement |
| Customer operations | Site, content, and account | Site, plugins, and account | Organization manages its content, users, and administrative access |
| Hosting | Platform | Chosen provider and customer | Customer-selected host, such as AWS; operator agreed |
| Database | Platform-managed for built-in features | Host or customer | Chosen database, potentially AWS RDS; operator agreed |
| Media storage | Platform | Host or plugins | Chosen storage, potentially AWS S3; operator agreed |
| Chat and calendar | Integrations or external tools | Plugins or external services | Selected OCS or external services; current OCS Messages and Calendar require Spring |
| Email groups | Marketing integrations or external tools | Plugins or external services | Selected provider; OCS email and AWS SES integration are planned |
| Backups and recovery | Provider infrastructure; verify export and restore options | Customer, host, or backup provider | Customer in Self; OCS only if included in a Plus agreement |
| Security and monitoring | Platform and customer account responsibilities | Shared by customer and provider | Customer in Self; OCS only for duties in a Plus agreement |
| Guidance | Vendor support | Community, host, or developer | Mentoring and transition guidance as agreed |

[WordPress.com](https://wordpress.com/support/com-vs-org/) provides managed
hosting and [platform security](https://wordpress.com/support/security/);
backup and restore features depend on the plan.

## Proposed OCS service levels

These are **proposals**, not guaranteed services; agree on scope, operator,
price, and availability.

| | Free — Prototype | Self — Customer-operated | Plus — OCS-supported |
|---|---|---|---|
| **Price** | **$0 student development**, subject to approval | **Infrastructure at cost** to the customer | **Agreed service contract**; infrastructure billing defined in the agreement |
| **Development** | Up to 16 weeks of student collaboration; further annual engagement by petition and approval | Organization owns and operates its application; OCS provides agreed transition guidance | Maintenance, upgrades, and development as specified in the contract |
| **Hosting and data** | Prototype with working code and documentation; up to one year of AWS hosting support may be considered, not guaranteed | Customer pays for and operates hosting, domain, and selected services | OCS may operate agreed infrastructure, database, and storage |
| **Operations** | Production support is not implied | Customer handles backups, security, monitoring, and recovery | Backups, security, monitoring, support, and paid intern consulting only as contracted |
| **Applications** | Scope depends on the approved project | Customer selects and operates applicable features | Communication and other selected services only where implemented and agreed |

- **Code ownership:** OCS-authored prototype code is intended to be MIT-licensed;
  review licenses for dependencies and customer-specific deliverables.
- **Customer access:** All three models should include administrator access and
  an agreed handoff.
- **Plus agreement:** Specify service boundaries, hosting charges, response
  expectations, access, and recovery. A complete managed Plus offering does
  not yet exist.

## Ownership and the handoff

- **Organization control:** Own the repository, domain, hosting accounts, data,
  and credentials; choose whether to adopt OCS platform updates. Template
  repositories may not share Git history, so the update method needs design
  and testing.
- **Operating roles:** Before launch, assign billing, deployments, security,
  monitoring, backups, recovery, support, and data access. Student work, intern
  consulting, and hosting are separate responsibilities.
- **Future changes:** Open source provides options, but moving services can
  still require migration work and expense.
