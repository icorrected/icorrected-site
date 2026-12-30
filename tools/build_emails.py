"""يولّد قوالب بريد Supabase Auth (عربي + فرنسي في رسالة واحدة) في email/*.html وملف العناوين email/subjects.txt.
الاستعمال: python tools/build_emails.py   (ثم الصق كل ملف في Supabase > Authentication > Emails > Source)
المتغيرات الخاصة بـ Supabase تبقى كما هي: {{ .ConfirmationURL }} {{ .Token }} {{ .Email }} {{ .NewEmail }} {{ .Data.first_name }}"""
# حساب التلميذ: صفحة /student/ وحدها ترسل role في بيانات التسجيل، والأستاذ لا يرسله أبدًا. لذلك يكفي {{ if .Data.role }} (آمن حين يغيب الحقل).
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
def either(student, teacher):
    return "{{ if .Data.role }}" + student + "{{ else }}" + teacher + "{{ end }}"


def code_box():
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 8px"><tr>'
            f'<td bgcolor="{SOFT}" align="center" style="background:{SOFT};border:1px dashed {RED};border-radius:12px;padding:14px 26px">'
            f'<div dir="ltr" style="font:800 34px/1.2 Consolas,\'Courier New\',monospace;letter-spacing:8px;color:{INK}">{{{{ .Token }}}}</div></td></tr></table>')


def confirm_student():
    def hi(t, sep):
        return f'<h1 style="margin:0 0 12px;font:700 29px/1.4 {FONT};color:{INK}">{t}{{{{ if .Data.full_name }}}}{sep}{{{{ .Data.full_name }}}}{{{{ end }}}}</h1>'

    def sub(t):
        return f'<div style="margin:26px 0 4px;font:700 22px {FONT};color:{INK}">{t}</div>'
    def cheer(lang, title, body):
        d, al = ("rtl", "right") if lang == "ar" else ("ltr", "left")
        return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="{d}" style="margin-top:14px"><tr>'
                f'<td bgcolor="{SOFT}" align="{al}" style="background:{SOFT};border:1px solid {LINE};border-radius:12px;padding:18px 20px;text-align:{al}">'
                f'<div style="font:700 20px/1.5 {FONT};color:{RED};margin-bottom:4px">{title}</div>'
                f'<div style="font:400 17px/1.8 {FONT};color:{INK2}">{body}</div></td></tr></table>')
    ar = (hi("مرحبًا بك في فضاء التلميذ", "، ")
          + p("يسعدنا انضمامك إلينا! بفتح هذا الحساب خطوتَ أول خطوة نحو فهم الرياضيات بهدوء، وبالسرعة التي تناسبك.")
          + p("هذا رمز تفعيل حسابك. اكتبه في صفحة «فعّل حسابك»:")
          + code_box()
          + btn(SITE + "/student/", "فتح فضاء التلميذ")
          + p("إن لم تفتح حسابًا في iCorrected فتجاهل هذه الرسالة، ولن يحدث شيء. لا تعطِ هذا الرمز لأحد.", mut=True, size=15)
          + sub("كيف تكمل تسجيلك؟")
          + steps("ar", ["افتح فضاء التلميذ واكتب رمز التفعيل المكوّن من 6 أرقام. إن انتهت صلاحيته، اطلب رمزًا جديدًا من الصفحة نفسها.",
                         "اكتب رمز مسار وتاريخ ازديادك، واختر مستواك في الإعدادي، ثم اضغط «فعّل حسابي». هذه الخطوة مرة واحدة فقط.",
                         "إن سألك الموقع «هل هذا قسمك؟» فأجب بنعم إن عرفت أستاذك. تظهر لك نقطك وفروضك المصحَّحة بعد أن يوافق.",
                         "افتح أول درس: شاهد الفيديو، واقرأ الملخص، وجرّب بيدك، ثم حلّ التمارين. في المرات القادمة تدخل ببريدك وكلمة السر فقط."])
          + cheer("ar", "أنت قادر على ذلك!", "لا أحد يفهم كل شيء من المرة الأولى. الخطأ جزء من التعلم، فأعد المحاولة: كل تمرين تحله يقرّبك من النجاح. عشر دقائق كل يوم تصنع فرقًا كبيرًا. بالتوفيق!"))
    fr = (hi("Bienvenue dans ton espace élève", ", ")
          + p("Nous sommes heureux de t’accueillir ! En ouvrant ce compte, tu as fait le premier pas pour comprendre les maths tranquillement, à ton rythme.")
          + p("Voici ton code d’activation. Écris-le dans la page « Active ton compte » :")
          + code_box()
          + btn(SITE + "/student/", "Ouvrir mon espace élève")
          + p("Si tu n’as pas créé de compte iCorrected, ignore ce message : rien ne se passera. Ne donne ce code à personne.", mut=True, size=15)
          + sub("Comment terminer ton inscription&nbsp;?")
          + steps("fr", ["Ouvre ton espace élève et écris le code d’activation à 6 chiffres. S’il a expiré, demandes-en un nouveau sur la même page.",
                         "Écris ton code Massar et ta date de naissance, choisis ton niveau au collège, puis appuie sur « Activer mon compte ». C’est à faire une seule fois.",
                         "Si le site te demande « C’est bien ta classe ? », réponds oui si tu reconnais ton professeur. Tes notes et tes contrôles corrigés apparaîtront après son accord.",
                         "Ouvre ton premier cours : regarde la vidéo, lis le résumé, essaie toi-même, puis fais les exercices. Les fois suivantes, ton e-mail et ton mot de passe suffisent."])
          + cheer("fr", "Tu peux y arriver&nbsp;!", "Personne ne comprend tout du premier coup. L’erreur fait partie de l’apprentissage, alors réessaie : chaque exercice réussi te rapproche de la réussite. Dix minutes par jour font une grande différence. Bon courage&nbsp;!"))
    return ar, fr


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
    sa, sf = confirm_student()
    return shell(either("رمز تفعيل حسابك في فضاء التلميذ · Ton code d’activation",
                        "أكّد بريدك لتفعيل حسابك واستلام 5 أوراق مجانية · Confirmez votre e-mail et recevez 5 copies gratuites"), either(sa, ar), either(sf, fr))


def recovery():
    code = code_box()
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
    # التلميذ يكتب الرمز في صفحة فضاء التلميذ؛ زر الموقع يفتح صفحة الأستاذ فلا يظهر له
    sa = (h1("رمزك في فضاء التلميذ")
          + p("هذا هو الرمز الذي طلبته لتفعيل حسابك كتلميذ أو لتغيير كلمة السر. اكتبه في صفحة «فضاء التلميذ» التي طلبته منها:")
          + code
          + p("إن لم تطلب ذلك فتجاهل هذه الرسالة، ولن تتغير كلمة سرك. لا تشارك الرمز مع أي شخص، فلن نطلبه منك أبدًا.", mut=True, size=15))
    sf = (h1("Ton code pour l’espace élève")
          + p("Voici le code demandé pour activer ton compte élève ou changer ton mot de passe. Écris-le dans la page « Espace élève » où tu l’as demandé :")
          + code
          + p("Si tu n’as rien demandé, ignore ce message : ton mot de passe ne changera pas. Ne donne jamais ce code, nous ne te le demanderons jamais.", mut=True, size=15))
    return shell("رمزك من iCorrected · Votre code iCorrected", either(sa, ar), either(sf, fr))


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
         "reset_password": (recovery, "رمزك من iCorrected · Votre code iCorrected"),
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
