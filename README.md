<div dir="rtl">

# برق من برای هوش مصنوعی (bargheman-mcp)

[![CI](https://github.com/aliab/bargheman-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/aliab/bargheman-mcp/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/aliab/bargheman-mcp)](https://github.com/aliab/bargheman-mcp/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**فارسی** · [English](README.en.md)

با این ابزار، دستیار هوش مصنوعی شما (Claude، ChatGPT، Cursor و …) به حساب [برق من](https://bargheman.com)
شما وصل می‌شود و می‌تواند **برنامه خاموشی**، قبض‌ها، پرداخت‌ها، مصرف برق، قرائت کنتور و اعلان‌هایتان را
بخواند و به سؤال‌هایتان جواب بدهد:

> «فردا برق خونه کی قطع می‌شه؟» · «مصرف این ماهم با ماه قبل چقدر فرق داره؟» · «قبض آخرم رو پرداخت کردم؟»

## شروع سریع

یکی از این دو راه را انتخاب کنید.

### راه ۱: Claude Desktop (ساده‌ترین، بدون ترمینال)

1. اگر [Claude Desktop](https://claude.ai/download) را ندارید، نصبش کنید و وارد حسابتان شوید.
2. فایل **[bargheman.mcpb](https://github.com/aliab/bargheman-mcp/releases/latest/download/bargheman.mcpb)** را دانلود کنید.
3. روی فایل دوبار کلیک کنید. Claude Desktop باز می‌شود؛ دکمه **Install** را بزنید.
   (اگر باز نشد: در Claude Desktop به **Settings ← Extensions** بروید و فایل را داخل پنجره بکشید.)
4. در یک گفتگوی جدید بنویسید: **«من رو توی برق من لاگین کن»**.
   یک پنجره مرورگر باز می‌شود. با شماره موبایل و کد پیامکی وارد شوید. پنجره خودش بسته می‌شود.
5. تمام! حالا بپرسید: «برنامه خاموشی این هفته خونه‌م رو بگو».

### راه ۲: هر برنامه دیگر (ChatGPT دسکتاپ، Cursor، VS Code، Claude Code و …)

1. [Node.js](https://nodejs.org) (نسخه ۲۲ یا بالاتر، گزینه LTS) را نصب کنید.
2. ترمینال را باز کنید (مک: برنامه Terminal، ویندوز: PowerShell) و این دستور را اجرا کنید:

</div>

```bash
npx -y github:aliab/bargheman-mcp setup
```

<div dir="rtl">

3. **ورود:** یک پنجره مرورگر روی سایت برق من باز می‌شود. با شماره موبایل و کد پیامکی وارد شوید. پنجره خودش بسته
   می‌شود. لازم نیست چیزی کپی کنید.
4. **اتصال خودکار:** برنامه‌های هوش مصنوعی نصب‌شده روی کامپیوترتان خودکار پیدا می‌شوند. Enter بزنید تا به همه‌شان
   وصل شود.
5. **برنامه را کامل ببندید و دوباره باز کنید.** حالا سؤالتان را بپرسید.

برای ورود به Chrome، Edge یا Brave نیاز دارید. اگر هیچ‌کدام را ندارید، راهنمای
[ورود دستی](docs/login.md#without-a-chromium-browser-manual-login) را ببینید.

## اتصال به هر برنامه

`setup` این کارها را خودکار انجام می‌دهد. این بخش برای وقتی است که بخواهید خودتان وصل کنید یا ببینید چه اتفاقی
افتاده. برای وصل کردن دوباره همه برنامه‌ها، فقط این دستور کافی است:

</div>

```bash
npx -y github:aliab/bargheman-mcp connect
```

<details>
<summary><b>Claude Desktop</b></summary>

<div dir="rtl">

ساده‌ترین روش، فایل `bargheman.mcpb` است (راه ۱ بالا). برای روش دستی، در Claude Desktop به
**Settings ← Developer ← Edit Config** بروید و این را در فایل بگذارید:

</div>

```json
{
  "mcpServers": {
    "bargheman": { "command": "npx", "args": ["-y", "github:aliab/bargheman-mcp"] }
  }
}
```

<div dir="rtl">

بعد Claude را کامل ببندید (مک: Cmd+Q، ویندوز: روی آیکون کنار ساعت راست‌کلیک ← Quit) و دوباره باز کنید.
در پنجره گفتگو، زیر دکمه ابزارها باید `bargheman` را ببینید.

</div>
</details>

<details>
<summary><b>ChatGPT</b></summary>

<div dir="rtl">

فقط **برنامه دسکتاپ ChatGPT** می‌تواند به ابزارهای روی کامپیوتر شما وصل شود. نسخه وب (chatgpt.com) و موبایل
این امکان را ندارند.

1. دستور `setup` یا `connect` را اجرا کنید. سرور در فایل `‎~/.codex/config.toml` ثبت می‌شود. برنامه دسکتاپ
   ChatGPT و Codex هر دو از همین فایل استفاده می‌کنند.
2. برنامه ChatGPT را کامل ببندید و دوباره باز کنید.
3. در **Settings ← MCP servers** باید `bargheman` را ببینید. اگر نبود، با **Add server** دستی اضافه کنید:
   نوع **STDIO**، دستور `npx` و آرگومان‌های `-y github:aliab/bargheman-mcp`.

پشتیبانی ChatGPT از سرورهای محلی هنوز تازه است و ممکن است در همه نسخه‌ها یا گفتگوها کار نکند. اگر به
مشکل خوردید، Claude Desktop مطمئن‌ترین گزینه است.

</div>
</details>

<details>
<summary><b>Cursor ،VS Code ،Windsurf ،Claude Code ،Gemini CLI ،LM Studio</b></summary>

<div dir="rtl">

دستور `connect` همه این برنامه‌ها را خودکار تنظیم می‌کند. برای اضافه کردن دستی، جزئیات هر برنامه در
[docs/clients.md](docs/clients.md) آمده است. برای Claude Code:

</div>

```bash
claude mcp add bargheman --scope user -- npx -y github:aliab/bargheman-mcp
```

</details>

<div dir="rtl">

> نسخه وب و موبایل Claude و ChatGPT مستقیم به این ابزار وصل نمی‌شوند، چون ابزار روی کامپیوتر خودتان اجرا
> می‌شود. از نسخه دسکتاپ استفاده کنید، یا ابزار را در حالت remote پشت یک تونل رایگان اجرا کنید:
> [docs/remote.md](docs/remote.md).

## بعد از اتصال چه بپرسم؟

- «قبض‌های من رو نشون بده»
- «این هفته برنامه خاموشی داریم؟ ساعتش کیه؟»
- «امروز برق قطع شده بود؟»
- «مصرف برقم توی سال گذشته رو مقایسه کن. کدوم ماه بیشتر بوده؟»
- «آخرین پرداختم کی بوده؟»
- «اعلان‌های جدید برق من رو بخون»

## وقتی نشست منقضی شد

ورود حدود یک ماه اعتبار دارد. وقتی تمام شد، دستیار خودش خبر می‌دهد. کافی است بگویید **«دوباره لاگینم کن»** تا
پنجره ورود باز شود، یا این دستور را اجرا کنید:

</div>

```bash
npx -y github:aliab/bargheman-mcp login
```

<div dir="rtl">

## حریم خصوصی و امنیت

- نشست فقط روی کامپیوتر خودتان ذخیره می‌شود (`‎~/.config/bargheman-mcp/config.json`) و فقط کاربر شما اجازه
  خواندنش را دارد.
- ورود را خودتان انجام می‌دهید. پنجره ورود از یک پروفایل موقت و خالی مرورگر استفاده می‌کند که بلافاصله بعد از
  ورود پاک می‌شود. این ابزار کد پیامکی شما را نمی‌بیند و کپچای سایت را دور نمی‌زند.
- همه ابزارها **فقط‌خواندنی** هستند. پرداخت قبض، ثبت درخواست و حذف یا اضافه کردن قبض عمداً پشتیبانی نمی‌شود.
- ارتباط فقط با `api.bargheman.com` است. هیچ داده‌ای جای دیگری ارسال نمی‌شود.

جزئیات: [docs/login.md](docs/login.md) · گزارش مشکل امنیتی: [SECURITY.md](SECURITY.md)

## ابزارها

| ابزار | کاربرد |
| --- | --- |
| `list_bills` | فهرست قبض‌های ذخیره‌شده در حساب |
| `get_planned_outages` | برنامه خاموشی آدرس قبض (پیش‌فرض: امروز تا ۵ روز بعد) |
| `get_outage_reports` | خاموشی‌های ثبت‌شده در یک روز |
| `get_payment_history` | سابقه پرداخت |
| `get_consumption_history` | سابقه مصرف در هر دوره (عادی، اوج، کم‌باری) |
| `get_last_meter_reading` | آخرین قرائت کنتور |
| `get_load_profile`، `get_monthly_load_profile` | نمودار مصرف کنتور هوشمند |
| `get_energy_package` | بسته انرژی فعال |
| `get_profile`، `get_notifications` | مشخصات و اعلان‌ها |
| `get_my_requests`، `trace_request`، `get_tickets` | درخواست‌ها و تیکت‌های پشتیبانی |
| `list_regions` | استان‌ها و مناطق |
| `api_get` | خواندن هر مسیر دیگری از API (فقط GET) |
| `login`، `auth_status`، `switch_session` | ورود و مدیریت نشست |

فهرست کامل: [docs/tools.md](docs/tools.md)

## دستورها

</div>

```text
npx -y github:aliab/bargheman-mcp <command>

  setup                      راه‌اندازی کامل: ورود + اتصال به برنامه‌ها
  login [--manual]           ورود دوباره
  connect [app…]             اتصال به برنامه‌های نصب‌شده
  status                     وضعیت نشست
  use <name>                 جابه‌جایی بین چند حساب
  logout [name] [--revoke]   حذف نشست
  install                    نمایش تنظیمات برای اضافه کردن دستی
```

<div dir="rtl">

## رفع اشکال

| مشکل | راه‌حل |
| --- | --- |
| دستیار ابزار bargheman را نمی‌بیند | برنامه را **کامل** ببندید و دوباره باز کنید. بعد `connect` را دوباره اجرا کنید. |
| `npx: command not found` | Node.js را از [nodejs.org](https://nodejs.org) نصب کنید و ترمینال را دوباره باز کنید. |
| پنجره ورود باز نمی‌شود | Chrome، Edge یا Brave لازم است. یا از `login --manual` استفاده کنید. |
| «نشست منقضی شده» | به دستیار بگویید «دوباره لاگینم کن» یا دستور `login` را اجرا کنید. |
| خطای شبکه | سایت برق من ممکن است با VPN کار نکند. VPN را خاموش کنید. |

بیشتر: [docs/troubleshooting.md](docs/troubleshooting.md) · وضعیت فعلی را با دستور `status` ببینید.

## برای توسعه‌دهنده‌ها

</div>

```bash
git clone https://github.com/aliab/bargheman-mcp.git && cd bargheman-mcp
npm install && npm test
node bin/bargheman-mcp.js setup     # از روی کلون، با مسیر کامل ثبت می‌شود
npm run build:mcpb                  # ساخت dist/bargheman.mcpb
```

<div dir="rtl">

راهنمای مشارکت: [CONTRIBUTING.md](CONTRIBUTING.md)

---

این پروژه غیررسمی است و وابستگی‌ای به برق من یا گردانندگانش ندارد. از همان API سایت استفاده می‌کند و اگر سایت
تغییر کند، ممکن است از کار بیفتد. مجوز: [MIT](LICENSE)

</div>
