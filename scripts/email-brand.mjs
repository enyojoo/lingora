/** Shared Lingora email chrome — matches app/globals.css tokens. */
export const brand = {
  bg: "#faf8f3",
  surface: "#fffef9",
  ink: "#24332e",
  green: "#28584b",
  muted: "#55665c",
  line: "#dcded2",
  sage: "#e3ece2",
};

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
 * }} copy
 */
export function renderEmail(copy) {
  const { bg, surface, ink, green, muted, line, sage } = brand;
  const icon = "{{ .SiteURL }}/icon.svg";
  const link = copy.href;
  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light"/>
<meta name="supported-color-schemes" content="light"/>
<title>${copy.titleEn} · ${copy.titleRu}</title>
</head>
<body style="margin:0;padding:0;background:${bg};color:${ink};font:16px/1.55 Arial,Helvetica,sans-serif;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${copy.preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${surface};border:1px solid ${line};border-radius:16px;overflow:hidden;">
<tr><td style="background:${sage};padding:28px 32px 20px;border-bottom:1px solid ${line};">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;padding-right:12px;"><img src="${icon}" width="38" height="38" alt="" style="display:block;"/></td>
<td style="font:700 28px Georgia,'Times New Roman',serif;letter-spacing:-1px;color:${green};">Lingora</td>
</tr></table>
<p style="margin:14px 0 0;font-size:13px;font-weight:600;color:${muted};">${copy.kicker}</p>
</td></tr>
<tr><td style="padding:28px 32px 8px;">
<h1 style="margin:0 0 8px;font:400 32px/1.15 Georgia,'Times New Roman',serif;letter-spacing:-0.04em;color:${ink};">${copy.titleRu}</h1>
<p style="margin:0 0 20px;font:400 22px/1.2 Georgia,'Times New Roman',serif;color:${green};">${copy.titleEn}</p>
<p style="margin:0 0 16px;color:${ink};">${copy.bodyRu}</p>
<p style="margin:0 0 28px;color:${muted};" lang="en">${copy.bodyEn}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:4px;background:${green};">
<a href="${link}" style="display:inline-block;padding:14px 22px;font-weight:bold;font-size:16px;color:#ffffff;text-decoration:none;">${copy.buttonRu} · ${copy.buttonEn}</a>
</td></tr></table>
<p style="margin:24px 0 0;font-size:13px;color:${muted};word-break:break-all;">${copy.footnoteRu}<br/><span lang="en">${copy.footnoteEn}</span><br/><a href="${link}" style="color:${green};">${link}</a></p>
</td></tr>
<tr><td style="padding:20px 32px 28px;border-top:1px solid ${line};font-size:12px;color:${muted};">
Lingora · Лингора — Learn a language. Discover each other.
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