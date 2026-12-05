---
layout: post
title: "OCS Business and Education: From Incubation to Independence"
description: "A 16-week path from student-built prototypes to independent operation, with hosting costs and support options."
permalink: /capstone/ocs-in-a-kit/business-path/
hide: true
---

## From incubation to independence

OCS helps nonprofits and incubator businesses explore technology solutions through student collaboration. Organizations can begin with a website and, when appropriate, continue toward a custom Business or Education application.

The goal is to give students authentic development experience while providing organizations with useful software, documentation, and a path toward independent operation.

The [OCS-in-a-Kit capstone]({{ '/capstone/ocs-in-a-kit/#business-comparison' | relative_url }}) summarizes the approach, and the [construction guide]({{ '/capstone/ocs-in-a-kit/construction/' | relative_url }}) describes the technology.

## 1. The 16-week project

{% include ocs-in-a-kit/technical-roadmap.svg theme=true %}

The engagement is organized into four stages. An organization may complete the website stage and stop there, or continue into application design and development.

| Stage | Student and customer work | Outcome |
|---|---|---|
| **Weeks 1–4: Website** | Define the audience and content; build and review a branded static site, navigation, and launch basics. | The organization may finish with a website and take over its operation. |
| **Weeks 5–8: Design** | If continuing, define the Business or Education problem, users, data, services, and operating costs. | Agree on an achievable application scope. |
| **Weeks 9–12: Develop** | Build selected frontend, backend, and data features; test with the organization. | Create and validate application components. |
| **Weeks 13–16: Handoff** | Validate the solution, document setup and operation, and transfer agreed access and responsibilities. | Establish a path toward customer-operated or supported operation. |

Scope, access, supervision, timeline, and acceptance criteria require mutual agreement. The actual work depends on student availability, project complexity, and the organization's participation.

### Returning projects and additional development

Organizations may request renewed student engagements or arrange paid intern support as they transition toward independent operation.

- **Returning projects:** Organizations may request up to **16 weeks of student work per year** for educational challenges such as relational data, machine learning, analytics, or AI. Approval, student availability, and a new scope are required. This is not a promise of continuous maintenance or production support.
- **Intern options:** OCS may offer available student consultants with relevant skills, availability, and rates. The pool may change each school year. Individual profiles are shared only with the person's consent.
- **Illustrative cost:** An example rate of **$25/hour**, with 8–12 hours per month, would be **$200–$300 per month**. This is an illustration, not a final quote or guaranteed rate.
- **Readiness and terms:** Interns are expected to have relevant computer science and full-stack experience. Readiness must be assessed individually. Availability, supervision, access, and responsibilities must be agreed before work begins.

## 2. What does the technology cost?

{% include ocs-in-a-kit/cost-roadmap.svg theme=true %}

The infrastructure examples below show how costs can grow as an organization moves from a static website to an application with a database and media storage.

These are **illustrative monthly USD estimates**, not AWS quotes or guaranteed prices. Choose one scenario; do not add the scenario totals together.

| Example deployment | Included assumptions | Estimated infrastructure |
|---|---|---|
| **Static website** | Eligible free static host; optional domain budgeted separately | **$0/month** hosting |
| **Simple application** | One [EC2](https://aws.amazon.com/ec2/pricing/) server running Flask and a small SQLite database | **~$20/month** |
| **Application with managed database** | The same server plus [RDS](https://aws.amazon.com/rds/pricing/) | **~$45/month** ($20 + $25) |
| **Application with database and media** | The same server and RDS plus [S3](https://aws.amazon.com/s3/pricing/) media storage | **~$55/month** ($20 + $25 + $10) |

### What can change the cost?

- **Database and backups:** SQLite requires its own backup and recovery plan. RDS can provide automated backups and point-in-time recovery when configured. The assumed $25 may not cover backup storage, retention, or high availability.
- **Media storage:** S3 costs vary with storage, requests, and data transfer. Events and media do not automatically require S3.
- **Domain:** An optional domain might cost approximately **$10/year**, depending on the domain and registrar.
- **Other infrastructure:** Public IPv4 addresses, monitoring, email delivery, storage, data transfer, taxes, and higher availability can add costs.
- **Support:** The $55 infrastructure example plus the illustrative intern support above would be **$255–$355 for one month**. This excludes the domain and other expenses. Infrastructure costs continue after support ends.
- **Actual pricing:** Use the [AWS Pricing Calculator](https://calculator.aws/#/createCalculator/ec2-enhancement) to estimate the selected deployment and verify backup and recovery requirements.

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) is an option only when the site's use complies with its policies. Choose another host for commercial transactions or SaaS applications.

## 3. What does independence mean?

{% include ocs-in-a-kit/handoff-roadmap.svg theme=true %}

The handoff is not simply transferring source code. It means the organization has the access, documentation, and operating responsibilities needed to maintain the agreed solution.

Taking ownership can feel daunting when a student developer may leave and not return. OCS can provide a path to renewed student projects or separately arranged support, subject to approval and availability.

### What the organization can manage

- **Content updates:** Where implemented, administrative features can let clients update events, press content, and other information without routine coding. Available controls depend on the selected site and features.
- **Application changes:** New features, integrations, and significant changes may require a developer.
- **Daily operation:** Hosting, security, backups, monitoring, recovery, and software updates still need an operator after handoff.

### Three ways to operate

| | **Free — Prototype** | **Self — Customer-operated** | **Plus — OCS-supported** |
|---|---|---|---|
| **Price** | $0 student development, subject to approval | Infrastructure paid by the customer | Agreed service contract; infrastructure billing defined in the agreement |
| **Development** | Up to 16 weeks of student collaboration; additional annual engagement by petition and approval | Customer operates the application; development help can be arranged for fixes or extensions | Maintenance, fixes, upgrades, and extensions as specified in the contract |
| **Hosting and data** | Prototype code and documentation; up to one year of AWS hosting support may be considered, but is not guaranteed | Customer pays for and operates hosting, domain, and selected services | OCS may operate agreed infrastructure, database, and storage |
| **Operations** | Production support is not implied | Customer handles backups, security, monitoring, and recovery | OCS handles only the operational responsibilities specified in the agreement |
| **Content** | Build agreed content and administrative features where available | Client manages content using available tools | Client manages content; agreed support may be included |

The key difference is who operates the application after the initial project. **Self** places that responsibility with the organization. **Plus** allows OCS to take on specifically agreed responsibilities for a fee.

## 4. Ownership and the handoff

Regardless of the operating option, the handoff should establish clear ownership and responsibilities.

- **Organization control:** The organization should own or control its repository, domain, hosting accounts, data, and credentials. It can choose whether to adopt future OCS platform updates.
- **Operating roles:** Before launch, assign responsibility for billing, deployments, security, monitoring, backups, recovery, support, and data access.
- **Code ownership:** OCS-authored prototype code is intended to be MIT-licensed. Dependencies and customer-specific deliverables require their own license review.
- **Documentation:** Provide setup instructions, operating guidance, and access information appropriate to the agreed solution.
- **Future changes:** Open-source code provides flexibility, but moving services or adopting upstream changes can still require migration work and expense.

Template repositories may not share Git history, so the approach for receiving future OCS updates needs to be designed and tested.

Student development, intern consulting, infrastructure, and ongoing operations are separate responsibilities. A Plus agreement should define service boundaries, hosting charges, response expectations, access, backups, and recovery.

## 5. OCS compared with popular options

The comparison below describes typical approaches to building and operating a website or application. These platforms do not provide identical features, and actual capabilities depend on plans, plugins, hosting, configuration, and development work.

WordPress in this comparison means **self-hosted WordPress.org**. [WordPress.com](https://wordpress.com/support/com-vs-org/) is a separate managed service with hosting and security features that vary by plan.

The OCS column describes existing capabilities and the capstone's intended direction. Some features are still being developed or would require client-specific implementation.

### Website and development

| Feature | Squarespace **[X]** | WordPress.org **[O]** | OCS **[O]** |
|---|---|---|---|
| Website structure and styling | **[C]** Hosted templates and custom CSS | **[C/G]** Themes; Sass with build tools | **[C/G]** OCS Sass, assets, and `_projects`; derivative selection in development |
| Markdown and HTML | **[C]** Markdown blocks and custom code | **[C/G]** HTML; Markdown through tools or plugins | **[C]** Markdown, HTML, and Jekyll-generated pages |
| GitHub version control | **[G]** External workflow for custom code | **[G]** Git workflow for custom code | **[C]** GitHub repositories and version history |
| VS Code and AI-assisted development | **[G]** External custom-code workflow | **[G]** Develop themes and plugins; AI tools optional | **[C/G]** VS Code with optional Copilot or other AI tools |
| Build and delivery workflow | **[C]** Platform-managed publishing | **[G]** Host and developer tools | **[C/G]** Pages Makefile and Jekyll; derivative automation in development |
| Static hosting | **[C]** Squarespace hosting | **[G]** Requires a host | **[C]** GitHub Pages where eligible, or another static host |

### Applications and operations

| Feature | Squarespace **[X]** | WordPress.org **[O]** | OCS **[O]** |
|---|---|---|---|
| Client content updates | **[C]** Platform editor | **[C/G]** Admin editor and plugins | **[C/G]** UI Builder and client-specific admin features |
| Backend and database | **[C/G]** Platform data and integrations; custom backend requires external hosting | **[C/G]** PHP and database with chosen hosting | **[C/G]** Flask and Spring, with AWS integrations selected for the client |
| Events and media | **[C/G]** Built-in features and integrations | **[G]** Plugins or external services | **[C/G]** Events and media; S3 integration when needed |
| Chat and calendar | **[G]** Integrations or external tools | **[G]** Plugins or external services | **[C/G]** OCS Messages and Calendar; availability depends on the selected integration and deployment |
| Email groups | **[G]** Marketing integrations | **[G]** Plugins or external services | **[G]** OCS email and AWS SES integration in development; other providers may be used |
| Business intelligence | **[G]** Integrations or external tools | **[G]** Plugins or external services | **[G]** Extend client data and APIs for analytics or applications such as XR training |
| Backups and security | **[C/G]** Platform and customer account responsibilities | **[G]** Customer, host, or provider | **[G]** Customer-operated in Self; OCS support only as agreed in Plus |
| Growth and independence | **[G]** Platform-managed environment and integrations | **[G]** Extend with code, plugins, and hosting | **[G]** Extend repositories, APIs, and independent services toward larger IT operations |

### Capability key

- **[C] Core:** Available in the platform or existing OCS Pages systems.
- **[G] Grow:** Requires code, configuration, plugins, integrations, or client-specific development. Work and costs vary.
- **[E] Enterprise-ready:** Verified against a specific deployment's security, reliability, operational, and compliance requirements. No product receives this rating automatically.
- **[O] Open:** The underlying platform source is open. Plugins, hosting, and external services may not be.
- **[X] Closed:** The platform is proprietary, even when it permits custom code or integrations.

Health-related applications need appropriate privacy, security, and regulatory review before using sensitive data.

Squarespace supports [Markdown blocks](https://support.squarespace.com/hc/en-us/articles/206543587-Markdown-cheat-sheet) and [custom code](https://support.squarespace.com/hc/articles/205815928). WordPress provides [developer APIs](https://developer.wordpress.org/apis/). Features and costs vary by plan, plugins, provider, and configuration.