"""يولّد قوالب بريد Supabase Auth (عربي + فرنسي في رسالة واحدة) في email/*.html وملف العناوين email/subjects.txt.
الاستعمال: python tools/build_emails.py   (ثم الصق كل ملف في Supabase > Authentication > Emails > Source)
المتغيرات الخاصة بـ Supabase تبقى كما هي: {{ .ConfirmationURL }} {{ .Token }} {{ .Email }} {{ .NewEmail }} {{ .Data.first_name }}"""
import os
from urllib.parse import quote

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "email")
os.makedirs(OUT, exist_ok=True)

RED, RED_D, INK, INK2, MUT, LINE, CREAM, SOFT = "#D2261C", "#A3180F", "#16130F", "#3B352E", "#6F675E", "#DDD6CB", "#F3EFE8", "#FAF8F4"
LOGO = "https://icorrected.ma/icon-192.png"
SITE = "https://icorrected.ma"
FONT = "'Times New Roman',Times,'Noto Serif',serif"      # الجسم: Times New Roman (احتياطي Noto Serif على أندرويد)


def btn(url, label, solid=True):
    bg, fg, bd = (RED, "#ffffff", RED) if solid else ("#ffffff", RED, RED)
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 6px"><tr>'
            f'<td bgcolor="{bg}" style="border-radius:10px;border:2px solid {bd}">'
            f'<a href="{url}" style="display:inline-block;padding:13px 30px;font:700 19px {FONT};color:{fg};text-decoration:none;border-radius:10px">{label}</a>'
            f'</td></tr></table>')


def block(lang, inner):
    rtl = lang == "ar"
    d, al = ("rtl", "right") if rtl else ("ltr", "left")
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="{d}" lang="{lang}">'
            f'<tr><td align="{al}" style="padding:30px 36px 8px;text-align:{al};font-family:{FONT};color:{INK};direction:{d}">{inner}</td></tr></table>')


def h1(t):
    return f'<h1 style="margin:0 0 12px;font:700 29px/1.4 {FONT};color:{INK}">{t}</h1>'


def p(t, mut=False, size=19):
    c = MUT if mut else INK2
    return f'<p style="margin:0 0 12px;font:400 {size}px/1.85 {FONT};color:{c}">{t}</p>'


def steps(lang, items):
    rtl = lang == "ar"
    d = "rtl" if rtl else "ltr"
    rows = ""
    for i, t in enumerate(items, 1):
        circle = (f'<td width="34" valign="top" style="padding:3px 0 12px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>'
                  f'<td align="center" bgcolor="{RED}" width="26" height="26" style="width:26px;height:26px;border-radius:13px;font:700 14px/26px {FONT};color:#fff">{i}</td></tr></table></td>')
        txt = f'<td valign="top" style="padding:0 0 12px;font:400 18px/1.7 {FONT};color:{INK2}">{t}</td>'
        rows += f'<tr>{circle}{txt}</tr>'
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="{d}" style="margin-top:6px">{rows}</table>'


def invite(lang):
    if lang == "ar":
        title, body, label = "ادعُ زملاءك", "لديك زملاء يقضون أمسياتهم في تصحيح الفروض؟ أخبرهم عن iCorrected، فهو يوفّر عليهم ساعات.", "أرسل الدعوة عبر واتساب"
        msg = "جرّبت iCorrected لتصحيح الفروض بسرعة، وأنصحك به: " + SITE
    else:
        title, body, label = "Invitez vos collègues", "Des collègues passent leurs soirées à corriger ? Parlez-leur d’iCorrected : il leur fait gagner des heures.", "Inviter par WhatsApp"
        msg = "J’utilise iCorrected pour corriger mes devoirs plus vite, je te le recommande : " + SITE
    wa = "https://wa.me/?text=" + quote(msg, safe="")
    d, al = ("rtl", "right") if lang == "ar" else ("ltr", "left")
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="{d}" style="margin-top:14px"><tr>'
            f'<td bgcolor="{SOFT}" align="{al}" style="background:{SOFT};border:1px solid {LINE};border-radius:12px;padding:18px 20px;text-align:{al}">'
            f'<div style="font:700 20px {FONT};color:{INK};margin-bottom:4px">{title}</div>'
            f'<div style="font:400 17px/1.7 {FONT};color:{MUT}">{body}</div>'
            f'{btn(wa, label, solid=False)}'
            f'</td></tr></table>')


HEADER = os.environ.get("EMAIL_HEADER", "ruqaa")        # ruqaa | modern | text


def header():
    """ترويسة مصوّرة بخط العلامة (تظهر كما هي في Gmail)، أو نصّية بخط النظام عند HEADER=text."""
    if HEADER in ("ruqaa", "modern"):
        return (f'<tr><td align="center" style="padding:6px 0 0;line-height:0;font-size:0">'
                f'<img src="{SITE}/email/header-{HEADER}.png" width="600" height="128" alt="iCorrected · القلم الأحمر · Le stylo rouge" '
                f'style="display:block;width:100%;max-width:600px;height:auto;border:0;margin:0 auto"></td></tr>')
    return (f'<tr><td align="center" style="padding:30px 36px 6px">'
            f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" dir="ltr"><tr>'
            f'<td valign="middle"><img src="{LOGO}" width="52" height="52" alt="iCorrected" style="display:block;width:52px;height:52px;border-radius:12px;border:0"></td>'
            f'<td valign="middle" align="left" style="padding:0 14px;text-align:left"><div style="font:800 22px {FONT};color:{INK};letter-spacing:.2px">iCorrected</div>'
            f'<div style="font:400 13px {FONT};color:{MUT}"><span dir="rtl">القلم الأحمر</span> · <span dir="ltr">Le stylo rouge</span></div></td>'
            f'</tr></table></td></tr>')


def shell(preheader, ar_inner, fr_inner):
    return f'''<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>iCorrected</title></head>
<body style="margin:0;padding:0;background:{CREAM}" bgcolor="{CREAM}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">{preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{CREAM}" style="background:{CREAM}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid {LINE};border-radius:16px;overflow:hidden" bgcolor="#ffffff">
<tr><td height="5" bgcolor="{RED}" style="height:5px;line-height:5px;font-size:0;background:{RED}">&nbsp;</td></tr>
{header()}
<tr><td>{block("ar", ar_inner)}</td></tr>
<tr><td style="padding:6px 36px"><div style="border-top:1px solid {LINE};height:1px;line-height:1px;font-size:0">&nbsp;</div></td></tr>
<tr><td>{block("fr", fr_inner)}</td></tr>
<tr><td align="center" style="padding:20px 36px 28px;font:400 14px/1.8 {FONT};color:{MUT}">
  رسالة آلية من iCorrected، لا حاجة للرد عليها · Message automatique, merci de ne pas répondre<br>
  <a href="{SITE}" style="color:{MUT};text-decoration:underline">icorrected.ma</a>
</td></tr>
</table></td></tr></table></body></html>'''


# ------------------------------------------------------------------ القوالب
def confirm():
    ar = (f'<h1 style="margin:0 0 12px;font:700 29px/1.4 {FONT};color:{INK}">مرحبًا بك في iCorrected{{{{ if .Data.first_name }}}}، {{{{ .Data.first_name }}}}{{{{ end }}}}</h1>'
          + p("أنشأتَ حسابك. بقيت خطوة واحدة: اضغط الزر لتأكيد بريدك الإلكتروني وتفعيل الحساب.")
          + btn("{{ .ConfirmationURL }}", "تأكيد بريدي")
          + p("إن لم تنشئ حسابًا في iCorrected فتجاهل هذه الرسالة، ولن يحدث شيء.", mut=True, size=15)
          + f'<div style="margin:26px 0 4px;font:700 22px {FONT};color:{INK}">خطواتك الأولى</div>'
          + steps("ar", ["أكّد بريدك بالزر أعلاه، ثم سجّل الدخول إلى حسابك.",
                         "أكمل بطاقتك كأستاذ (مادتك وأقسامك ومؤسستك)، فنضيف إلى رصيدك <b>5 أوراق تصحيح مجانية</b> لتجربة البرنامج.",
                         "سيظهر زر تحميل البرنامج في صفحة حسابك. تمسح أوراق فرضك، يصحّحها iCorrected، تراجعها أنت، ثم تُصدّر النقط إلى مسار."])
          + invite("ar"))
    fr = (f'<h1 style="margin:0 0 12px;font:700 29px/1.4 {FONT};color:{INK}">Bienvenue sur iCorrected{{{{ if .Data.first_name }}}}, {{{{ .Data.first_name }}}}{{{{ end }}}}</h1>'
          + p("Votre compte est créé. Il reste une étape : cliquez sur le bouton pour confirmer votre adresse e-mail et activer le compte.")
          + btn("{{ .ConfirmationURL }}", "Confirmer mon e-mail")
          + p("Si vous n’avez pas créé de compte iCorrected, ignorez ce message : rien ne se passera.", mut=True, size=15)
          + f'<div style="margin:26px 0 4px;font:700 22px {FONT};color:{INK}">Vos premiers pas</div>'
          + steps("fr", ["Confirmez votre e-mail avec le bouton ci-dessus, puis connectez-vous à votre compte.",
                         "Complétez votre fiche d’enseignant (matière, classes, établissement) : nous ajoutons <b>5 copies de correction gratuites</b> à votre solde pour essayer le logiciel.",
                         "Le bouton de téléchargement du logiciel apparaîtra sur la page de votre compte. Vous scannez les copies, iCorrected les corrige, vous les relisez, puis vous exportez les notes vers Massar."])
          + invite("fr"))
    return shell("أكّد بريدك لتفعيل حسابك واستلام 5 أوراق مجانية · Confirmez votre e-mail et recevez 5 copies gratuites", ar, fr)


def recovery():
    code = (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 8px"><tr>'
            f'<td bgcolor="{SOFT}" align="center" style="background:{SOFT};border:1px dashed {RED};border-radius:12px;padding:14px 26px">'
            f'<div dir="ltr" style="font:800 34px/1.2 Consolas,\'Courier New\',monospace;letter-spacing:8px;color:{INK}">{{{{ .Token }}}}</div></td></tr></table>')
    ar = (h1("إعادة تعيين كلمة السر")
          + p("طلبتَ إعادة تعيين كلمة سر حسابك. أدخل هذا الرمز في برنامج iCorrected:")
          + code
          + p("أو أعدّها من موقعك مباشرة بالضغط على الزر:")
          + btn("{{ .ConfirmationURL }}", "تعيين كلمة سر جديدة")
          + p("إن لم تطلب ذلك فتجاهل هذه الرسالة، ولن تتغير كلمة سرك. لا تشارك الرمز مع أي شخص، فلن نطلبه منك أبدًا.", mut=True, size=15))
    fr = (h1("Réinitialisation du mot de passe")
          + p("Vous avez demandé la réinitialisation du mot de passe de votre compte. Saisissez ce code dans le logiciel iCorrected :")
          + code
          + p("Ou réinitialisez-le directement depuis le site en cliquant sur le bouton :")
          + btn("{{ .ConfirmationURL }}", "Choisir un nouveau mot de passe")
          + p("Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe ne changera pas. Ne communiquez jamais ce code, nous ne vous le demanderons jamais.", mut=True, size=15))
    return shell("رمز إعادة تعيين كلمة السر · Code de réinitialisation du mot de passe", ar, fr)


def change_email():
    ar = (h1("تأكيد بريدك الجديد")
          + p("طلبتَ تغيير بريد حسابك من <b dir=\"ltr\">{{ .Email }}</b> إلى <b dir=\"ltr\">{{ .NewEmail }}</b>. اضغط الزر لتأكيد التغيير.")
          + btn("{{ .ConfirmationURL }}", "تأكيد البريد الجديد")
          + p("إن لم تطلب ذلك فتجاهل هذه الرسالة، وسيبقى بريدك كما هو.", mut=True, size=15))
    fr = (h1("Confirmez votre nouvelle adresse")
          + p("Vous avez demandé à changer l’e-mail de votre compte de <b>{{ .Email }}</b> vers <b>{{ .NewEmail }}</b>. Cliquez sur le bouton pour confirmer.")
          + btn("{{ .ConfirmationURL }}", "Confirmer la nouvelle adresse")
          + p("Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre adresse restera inchangée.", mut=True, size=15))
    return shell("أكّد بريدك الجديد · Confirmez votre nouvelle adresse e-mail", ar, fr)


FILES = {"confirm_signup": (confirm, "مرحبًا بك في iCorrected · Bienvenue sur iCorrected"),
         "reset_password": (recovery, "رمز إعادة تعيين كلمة السر · Réinitialisation du mot de passe"),
         "change_email": (change_email, "أكّد بريدك الجديد · Confirmez votre nouvelle adresse")}

if __name__ == "__main__":
    subj = []
    for name, (fn, subject) in FILES.items():
        with open(os.path.join(OUT, name + ".html"), "w", encoding="utf-8") as f:
            f.write(fn())
        subj.append(f"{name}.html\n  Subject: {subject}\n")
    with open(os.path.join(OUT, "subjects.txt"), "w", encoding="utf-8") as f:
        f.write("Supabase > Authentication > Emails: الصق كل ملف في Source وضع الـSubject المقابل.\n\n" + "\n".join(subj))
    print("ok:", ", ".join(FILES))
