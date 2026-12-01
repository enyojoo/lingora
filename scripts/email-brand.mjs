/** Shared Lingora email chrome (matches app/globals.css tokens). */
export const brand = {
  bg: "#faf8f3",
  surface: "#fffef9",
  ink: "#24332e",
  green: "#28584b",
  muted: "#55665c",
  line: "#dcded2",
  sage: "#e3ece2",
};

// Mail apps (Gmail, Outlook, Apple Mail) block images embedded as data: URIs, so the logo is the public
// file the site already serves. It must stay reachable at this address for the email to show it.
const siteOrigin = (process.env.LINGORA_EMAIL_SITE_URL || "https://mylingora.vercel.app").replace(/\/$/, "");
const emailLogoSrc = `${siteOrigin}/lingora-192.png`;

/**
 * @param {{
 *   preheader: string;
 *   kicker: string;
 *   titleRu: string;
 *   titleEn: string;
 *   bodyRu: string;
 *   bodyEn: string;
 *   buttonRu: string;
 *   buttonEn: string;
 *   href: string;
 *   footnoteRu: string;
 *   footnoteEn: string;
 *   steps?: [string, string][];
 *   noteRu?: string;
 *   noteEn?: string;
 * }} copy
 */
export function renderEmail(copy) {
  const { bg, surface, ink, green, muted, line, sage } = brand;
  const link = copy.href;
  const rose = "#f9e0dd", gold = "#f0b94a", edge = "#1b4638";
  const steps = (copy.steps ?? [])
    .map(
      ([ru, en], i) => `<tr>
<td width="36" valign="top" style="padding:0 0 14px;"><div style="width:28px;height:28px;border-radius:14px;background:${gold};color:#4a3300;font:bold 14px/28px Arial,sans-serif;text-align:center;">${i + 1}</div></td>
<td class="ink" valign="top" style="padding:3px 0 14px;font-size:15px;line-height:1.4;color:${ink};"><strong>${ru}</strong><br/><span class="soft" style="color:${muted};" lang="en">${en}</span></td>
</tr>`
    )
    .join("");
  const note =
    copy.noteRu && copy.noteEn
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0;"><tr><td style="background:${rose};border-radius:14px;padding:14px 18px;font-size:14px;line-height:1.45;color:${ink};">${copy.noteRu}<br/><span style="color:${muted};" lang="en">${copy.noteEn}</span></td></tr></table>`
      : "";
  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light dark"/>
<meta name="supported-color-schemes" content="light dark"/>
<title>${copy.titleEn} · ${copy.titleRu}</title>
<style>
@media (prefers-color-scheme: dark) {
  .page { background:#14211c !important; }
  .card { background:#1f302a !important; border-color:#3a5446 !important; }
  .band { background:#284236 !important; }
  .ink { color:#f3f1e6 !important; }
  .soft { color:#bcc8be !important; }
  .lnk { color:#a6dcc1 !important; }
}
@media (max-width: 480px) { .pad { padding-left:20px !important; padding-right:20px !important; } }
</style>
</head>
<body class="page" style="margin:0;padding:0;background:${bg};color:${ink};font:16px/1.55 Arial,Helvetica,sans-serif;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${copy.preheader}</span>
<table class="page" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};padding:28px 14px;">
<tr><td align="center">
<table class="card" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:${surface};border:2px solid ${line};border-radius:28px;overflow:hidden;">
<tr><td class="band pad" style="background:${sage};padding:26px 36px 22px;border-bottom:2px solid ${line};">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;padding-right:12px;"><img src="${emailLogoSrc}" width="42" height="42" alt="Lingora" style="display:block;border:0;border-radius:12px;"/></td>
<td class="ink" style="font:700 30px Georgia,'Times New Roman',serif;letter-spacing:-1px;color:${green};">Lingora</td>
</tr></table>
<p class="soft" style="margin:14px 0 0;font-size:12px;font-weight:bold;letter-spacing:1.4px;text-transform:uppercase;color:${muted};">${copy.kicker}</p>
</td></tr>
<tr><td class="pad" style="padding:32px 36px 8px;">
<h1 class="ink" style="margin:0 0 6px;font:700 34px/1.12 Georgia,'Times New Roman',serif;letter-spacing:-0.03em;color:${ink};">${copy.titleRu}</h1>
<p class="soft" style="margin:0 0 22px;font:italic 22px/1.2 Georgia,'Times New Roman',serif;color:${green};">${copy.titleEn}</p>
<p class="ink" style="margin:0 0 12px;color:${ink};">${copy.bodyRu}</p>
<p class="soft" style="margin:0 0 26px;color:${muted};" lang="en">${copy.bodyEn}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:16px;background:${green};border-bottom:4px solid ${edge};">
<a href="${link}" style="display:inline-block;padding:15px 26px;font-weight:bold;font-size:16px;line-height:1.3;color:#ffffff;text-decoration:none;border-radius:16px;">${copy.buttonRu}<br/><span style="font-weight:normal;font-size:13px;opacity:0.9;">${copy.buttonEn}</span></a>
</td></tr></table>
${steps ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:30px 0 0;">${steps}</table>` : ""}
${note}
<p class="soft" style="margin:26px 0 0;font-size:13px;color:${muted};word-break:break-all;">${copy.footnoteRu}<br/><span lang="en">${copy.footnoteEn}</span><br/><a class="lnk" href="${link}" style="color:${green};">${link}</a></p>
</td></tr>
<tr><td class="pad" style="padding:22px 36px 30px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:2px solid ${line};padding-top:16px;font-size:12px;line-height:1.5;color:${muted};" class="soft">
<strong>Lingora · Лингора</strong><br/>Learn a language. Discover each other. · Учите язык. Узнавайте друг друга.<br/>Private by default: your notes and recordings stay yours unless you share them. · Личное по умолчанию: заметки и записи остаются вашими, пока вы ими не поделитесь.
</td></tr></table>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** Supabase GoTrue appends token_hash to the redirect URL you pass at invite time. */
export const inviteHref =
  "{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}";
export const recoveryHref =
  "{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}";