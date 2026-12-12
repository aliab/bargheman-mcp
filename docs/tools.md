# Tool reference

Dates sent to the API are Solar Hijri (Jalali) and look like `YYYY/MM/DD`, for example `1405/09/21`.
Persian and Arabic digits are accepted, and so are `-` and `.` as separators. Bill ids (شناسه قبض) are
digits, usually 13 of them; `list_bills` returns them.

Data tools are annotated `readOnlyHint: true`. Only `login` and `switch_session` change anything, and what
they change is the local config file.

## Session

| Tool | Arguments | Description |
| --- | --- | --- |
| `login` | none | Opens a bargheman.com login window on the user's computer and returns right away. The session is saved in the background once the user has logged in. |
| `auth_status` | none | Lists saved sessions and their expiry, shows the state of a running login, and makes one live check. Also returns today's Jalali date. |
| `switch_session` | `name` | Makes another saved account the active one. |

## Bills and outages

| Tool | Arguments | Description |
| --- | --- | --- |
| `list_bills` | none | Bills saved in the account, with ids, titles and amounts. Start here. |
| `get_planned_outages` | `bill_id`, `from_date?`, `to_date?` | Planned outages (برنامه خاموشی) for the bill's address. Defaults to today through today + 5 days. |
| `get_outage_reports` | `bill_id`, `date?` | Planned and unplanned outages recorded on one day. Defaults to today. |
| `get_payment_history` | `bill_id`, `from_year?` | Payments since a Jalali year (default `1397`). |

## Consumption

| Tool | Arguments | Description |
| --- | --- | --- |
| `get_consumption_history` | `bill_id`, `from_year?` | Usage per billing period: normal, peak and off-peak kWh, plus amounts. |
| `get_last_meter_reading` | `bill_id` | Latest meter reading. |
| `get_load_profile` | `bill_id`, `date?` (Gregorian `YYYY-MM-DD`) | Usage curve for one day. Smart meters only. |
| `get_monthly_load_profile` | `bill_id`, `start_date`, `end_date` | Daily totals between two dates. Smart meters only. |
| `get_energy_package` | `bill_id` | Active prepaid energy package (بسته انرژی). |

## Account

| Tool | Arguments | Description |
| --- | --- | --- |
| `get_profile` | none | Verified identity info. |
| `get_notifications` | `page?`, `page_size?`, `include_read?` | Inbox notifications, newest first. |
| `get_my_requests` | none | Service requests filed with the distribution company. |
| `trace_request` | `ref_code` | Status of one request, by its tracking code (کد رهگیری). |
| `get_tickets` | none | Support tickets. |
| `list_regions` | `type?`, `code?` | Provinces, or the regions inside one. Public; no login needed. |
| `api_get` | `path`, `query?` | Read-only GET to any `/api/...` path, for data the other tools don't cover. |

## What is deliberately not exposed

bargheman.com also has endpoints for paying bills, filing requests, and adding or removing saved bills.
They aren't exposed here: an assistant shouldn't be able to spend money or change your account. Endpoints
protected by reCAPTCHA (OTP, payment data) are never called.
