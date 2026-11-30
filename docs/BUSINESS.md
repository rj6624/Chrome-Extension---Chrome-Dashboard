# Founder metrics and operating budget

The initial audience is freelancers, developers, designers and researchers organizing multiple projects. Recruit 20–30 beta testers. Observe whether each can open a useful bookmark within two minutes of activation. Review conversion and first renewal once 100 trials have activated. These are validation targets. No conversion rate or revenue forecast is assumed.

## Funnel definitions

Run `pnpm metrics 2026-11-01T00:00:00Z 2026-12-01T00:00:00Z` against the commercial database. Time windows are UTC, start-inclusive and end-exclusive. Keep production and test databases separate. Set METRICS_EXCLUDED_USER_IDS for controlled internal accounts. Product use is optional and off by default.

| Metric | Definition |
| --- | --- |
| Registered profiles | Registration records first seen in the window. Some abandoned records expire. This is a retained-registration measure, distinct from Web Store installs |
| Activated trials | Unique non-test trial records originally activated in the window |
| Consented meaningful users | Members of the activated cohort with a consented first save, search or launch event in the window. Consent bias and 90-day TTL limit interpretation |
| Checkout accounts | Members of the activated cohort with a recorded live subscription creation before observation end |
| Converted users | Members of the activated cohort with a verified live payment recorded before observation end |
| Cohort conversion | Converted users divided by activated trials. Report an empty denominator explicitly |
| Active accounts | Distinct users with a non-held live paid period covering observation end |
| MRR | Active covered accounts times US$1. This excludes taxes and is a normalized run rate, separate from cash settlement |
| Renewal payments | Verified later periods for a subscription already observed, recorded during the window |
| Cancellations | Live subscriptions with a cancellation request timestamp in the window |
| Payment failures | Durably processed, attributable provider failure events in the window. Multiple provider attempts can belong to one account |

For first-renewal review, group by original paid subscription and consider only accounts whose first billing period ended before the observation cutoff. Count a second verified period for that same subscription. Report pending or late provider events separately. Do not use all activated trials as the renewal denominator.

Optional telemetry allows four fixed action names, batched on an existing license refresh. It contains no URL, title, note, domain, tag, saved-content identifier or search text. Each action is recorded at most once per account while retained. Disabling consent clears pending local events. Operational billing counts are separate from consented usage.

## Monthly worksheet

| Cost category | Working assumption |
| --- | --- |
| Fixed commercial infrastructure | Target US$25–$40/month total for an early Vercel commercial plan, Atlas and email allocation. Confirm actual plans, taxes, regional charges and quotas |
| Variable infrastructure | Requests, function time, database usage, email sends and bandwidth above plan allowances. Measure usage before upgrading |
| Payment fees and settlement | Enter the merchant’s actual percentage, fixed fee per charge, currency conversion and taxes. No fee schedule has been assumed |
| Refunds and disputes | Record refunded principal, non-returned fees and dispute charges separately |
| Development | AI tools, domain registration, Chrome developer registration and other subscriptions belong in the founder’s actual cost ledger |
| Founder time | Record monthly support and development hours times a chosen hourly rate |

For N successful monthly charges at US$1, gross billings are N dollars. Contribution per charge equals US$1 less confirmed variable payment and delivery costs. Break-even subscribers equal fixed monthly costs divided by positive per-charge contribution, rounded up. At zero variable cost only, US$25–$40 fixed cost would require 25–40 paying subscribers before founder time. Replace this illustrative floor with actual merchant terms before making pricing decisions.

