---
layout: post
title: "OCS Business and Education: From Incubation to Independence"
description: "Consulting roadmap, hosting costs, and independent operation for organizations."
permalink: /capstone/ocs-in-a-kit/business-path/
hide: true
---

## Purpose and status

This journey is a win-win: students learn by solving real problems,
while clients gain enterprise full-stack assets they can own and operate.
Clients can choose a website or continue toward a Business or Education
application; the capstone targets completion of these capabilities before week
8 of the first customer engagements.
The [OCS-in-a-Kit capstone]({{ '/capstone/ocs-in-a-kit/#business-comparison' | relative_url }})
summarizes the journey, and the [construction guide]({{ '/capstone/ocs-in-a-kit/construction/' | relative_url }})
describes the technology.

## The 16-week path

{% include ocs-in-a-kit/technical-roadmap.svg theme=true %}

| Stage | Student and customer work | Decision or outcome |
|---|---|---|
| Weeks 1–4: Website | Define the audience and content; build and review a branded static site, navigation, and launch basics. | The organization may finish with Website and take over the site. |
| Weeks 5–8: Design | If continuing, define the Business or Education problem, users, data, services, and operating costs. | Agree on an achievable full-stack scope. |
| Weeks 9–12: Develop | Build selected frontend, backend, and data features; test with the organization. | Students gain full-stack experience; the organization gains application assets. |
| Weeks 13–16: Handoff | Validate the solution, document setup and operation, and transfer agreed access and responsibilities. | The organization has a path to operating its own application and services. |

Scope, access, supervision, timeline, and acceptance criteria require mutual
agreement.

### Returning projects and maintenance

Organizations can request renewed student engagements or arrange paid intern
support as they transition to independent operation.

- **Returning projects:** Request up to **16 weeks of free work per year** for
  educational challenges such as relational data, machine learning, analytics,
  or AI. Approval, student availability, and a new scope are required; free
  development does not promise continuous maintenance or production support.
- **Intern options:** OCS will offer a choice of available consultants,
  with skills, availability, and rates; the pool may renew each school
  year. Share individual profiles only with the person's consent.
- **Illustrative cost:** As of December 5, 2026, approximately **$25/hour** for a
  minimum of **8–12 hours per month** is **$200–$300** for that month,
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

## What does it mean to be independent?

{% include ocs-in-a-kit/handoff-roadmap.svg theme=true %}

Taking ownership can be daunting when a developer may leave and not return.
Recurring student projects support CTE learning and offer clients a path back
to help, subject to approval and availability.

- **Content updates:** Admin features will let clients update events
  and press content on Home, Event, or Product pages without routine coding.
  The available controls will depend on the chosen site and features.
- **Development needs:** After handoff, development should generally be light
  unless the client extends features or a bug needs fixing. Hosting, security,
  backups, and updates still need an operator.

| | Free — Prototype | Self — Customer-operated | Plus — OCS-supported |
|---|---|---|---|
| **Price** | **$0 student development**, subject to approval | **Infrastructure at cost** to the customer | **Agreed service contract**; infrastructure billing defined in the agreement |
| **Development** | Up to 16 weeks of student collaboration; further annual engagement by petition and approval | Client operates the application; development help for fixes or extensions as needed | Maintenance, fixes, upgrades, and extensions as specified in the contract |
| **Hosting and data** | Prototype with working code and documentation; up to one year of AWS hosting support may be considered, not guaranteed | Customer pays for and operates hosting, domain, and selected services | OCS may operate agreed infrastructure, database, and storage |
| **Operations** | Production support is not implied | Customer handles backups, security, monitoring, and recovery | Backups, security, monitoring, support, and paid intern consulting only as contracted |
| **Content** | Build agreed content and admin features where available | Client manages content using available tools | Client manages content; agreed support is available |

- **Code ownership:** OCS-authored prototype code is intended to be MIT-licensed;
  review licenses for dependencies and customer-specific deliverables.
- **Client readiness:** Provide administrator access, documentation, and
  guidance for updating content and operating the agreed features.
- **Plus agreement:** Specify service boundaries, hosting charges, response
  expectations, access, and recovery.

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

## OCS compared with popular options

These checklists compare typical ways to build and operate a site or
application, not identical features or guaranteed services. WordPress here is
**self-hosted WordPress.org**; [WordPress.com](https://wordpress.com/support/com-vs-org/)
offers managed hosting and security, with backup and restore features depending
on the plan. The OCS column describes the capstone's target capabilities.

### Frontend and development

| Feature | Squarespace **[X]** | WordPress.org **[O]** | OCS **[O]** |
|---|---|---|---|
| Website structure and styling | **[C]** Hosted templates and custom CSS | **[C/G]** Themes; Sass with build tools | **[C/G]** OCS Sass, assets, and `_projects`; derivative selection in development |
| Markdown and HTML | **[C]** Markdown blocks and custom code | **[C/G]** HTML; Markdown via tools or plugins | **[C]** Markdown, HTML, and Jekyll generate static pages |
| GitHub version control | **[G]** External workflow for custom code | **[G]** Git workflow for custom code | **[C]** GitHub repositories and version history |
| VS Code and AI-assisted development | **[G]** External custom-code workflow | **[G]** Develop themes and plugins; AI tools optional | **[C/G]** VS Code with optional Copilot or other AI tools |
| Build and delivery workflow | **[C]** Platform-managed publishing | **[G]** Host and developer tools | **[C/G]** Pages Makefile and Jekyll; derivative automation in development |
| Static hosting | **[C]** Squarespace hosting | **[G]** Requires a host | **[C]** GitHub Pages where eligible, or another static host |

### Backend and operation

| Feature | Squarespace **[X]** | WordPress.org **[O]** | OCS **[O]** |
|---|---|---|---|
| Client content updates | **[C]** Platform editor | **[C/G]** Admin editor and plugins | **[C/G]** UI Builder and client-specific admin features developed during the engagement |
| Backend and database | **[C/G]** Built-in services and integrations | **[C/G]** PHP and database with chosen hosting | **[C/G]** Flask and Spring, with AWS integrations selected for the client |
| Events and media | **[C/G]** Built-in features and integrations | **[G]** Plugins or external services | **[C/G]** Events and media; AWS S3 API integration when needed |
| Chat and calendar | **[G]** Integrations or external tools | **[G]** Plugins or external services | **[C]** OCS Messages and Calendar integrate with Spring |
| Email groups | **[G]** Marketing integrations | **[G]** Plugins or external services | **[G]** OCS email and AWS SES integration in development; other providers may be used |
| Business intelligence | **[G]** Integrations or external tools | **[G]** Plugins or external services | **[G]** Extend client data and APIs for analytics or applications such as XR training |
| Backups and security | **[C/G]** Platform and customer account responsibilities | **[G]** Customer, host, or provider | **[G]** Customer-operated in Self; OCS support only as agreed in Plus |
| Growth and independence | **[G]** Platform-managed environment and integrations | **[G]** Extend with code, plugins, and hosting | **[G]** Extend repositories, APIs, and independent services toward larger IT operations |

**Capability key**

- **[C] Core:** Available in the platform or existing OCS Pages systems.
- **[G] Grow:** Extend through code, configuration, plugins, or integrations;
  work and costs vary. OCS derivative and client-specific features are in development.
- **[E] Enterprise-ready:** Verified against a specific deployment's security,
  reliability, operational, and compliance requirements. No product receives
  this rating automatically.
- **[O] Open:** The underlying platform source is open; plugins, hosting, and
  external services may not be.
- **[X] Closed:** The platform is proprietary, even when it permits custom code
  or integrations.

Health-related applications need appropriate privacy, security, and regulatory
review before using sensitive data.

Squarespace supports [Markdown blocks](https://support.squarespace.com/hc/en-us/articles/206543587-Markdown-cheat-sheet)
and [custom code](https://support.squarespace.com/hc/articles/205815928);
WordPress provides [developer APIs](https://developer.wordpress.org/apis/).
Features and costs vary by plan, plugins, provider, and configuration.
