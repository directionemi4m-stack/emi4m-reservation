import { createTransport } from "nodemailer";
import { estCopieDeTest } from "@/lib/modeTest";

const COULEUR_SLATE = "#2C3E50";
const COULEUR_ACCENT = "#2980B9";

const EMAIL_DIRECTION = process.env.EMAIL_DIRECTION || "direction.emi4m@gmail.com";

// Échappe un texte saisi (nom, salle, motif…) avant de l'insérer dans le HTML d'un mail.
function h(t: string | null | undefined) {
  return String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function transporteurSmtp() {
  return createTransport({
    host: process.env.EMAIL_SERVER_HOST,
    port: Number(process.env.EMAIL_SERVER_PORT ?? 587),
    auth: {
      user: process.env.EMAIL_SERVER_USER,
      pass: process.env.EMAIL_SERVER_PASSWORD,
    },
  });
}

function creerTransporteur(): Pick<ReturnType<typeof transporteurSmtp>, "sendMail" | "verify"> {
  // Copie de test : le mail est seulement affiché dans le terminal, jamais envoyé.
  if (estCopieDeTest()) {
    return {
      sendMail: (async (mail: { to?: unknown; subject?: string }) => {
        console.log(`[copie de test] mail NON envoyé à ${JSON.stringify(mail.to)} : ${mail.subject}`);
        return { accepted: [], rejected: [], pending: [], messageId: "copie-de-test", envelope: { from: false, to: [] }, response: "non envoyé" };
      }) as unknown as ReturnType<typeof transporteurSmtp>["sendMail"],
      verify: (async () => true) as ReturnType<typeof transporteurSmtp>["verify"],
    };
  }
  return transporteurSmtp();
}

interface Destinataire {
  nom: string;
  email: string;
}

export async function envoyerMailDemandeSalle(params: {
  destinataires: Destinataire[];
  sujet: string;
  corps: string;
}) {
  const { destinataires, sujet, corps } = params;
  const transport = creerTransporteur();

  const resultat = await transport.sendMail({
    to: destinataires.map((d) => ({ name: d.nom, address: d.email })),
    from: process.env.EMAIL_FROM,
    subject: sujet,
    text: corps,
  });

  const echecs = resultat.rejected.filter(Boolean);
  if (echecs.length > 0) {
    throw new Error(`Envoi impossible pour : ${echecs.join(", ")}`);
  }
}

function formatterDateFr(date: Date) {
  return date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function formatterHeure(date: Date) {
  return date.toISOString().slice(11, 16);
}

interface LigneMail {
  date: Date;
  heureDebut: Date;
  heureFin: Date;
  creneauBloquant?: string | null;
}

interface ParametresNouvelleDemande {
  prof: { nom: string; prenom: string; email: string };
  salle: { nom: string; commune: { nom: string } };
  enAttente: LigneMail[];
  refusees: LigneMail[];
}

export async function envoyerMailNouvelleDemande(params: ParametresNouvelleDemande) {
  const { prof, salle, enAttente, refusees } = params;
  const transport = creerTransporteur();

  const ligneTexte = (l: LigneMail) =>
    `${formatterDateFr(l.date)} ${formatterHeure(l.heureDebut)}–${formatterHeure(l.heureFin)}`;

  const texte = [
    `Nouvelle demande de réservation de ${prof.prenom} ${prof.nom} (${prof.email})`,
    `Salle : ${salle.commune.nom} — ${salle.nom}`,
    "",
    "Dates en attente de validation :",
    ...enAttente.map((l) => `- ${ligneTexte(l)}`),
    ...(refusees.length
      ? [
          "",
          "Dates rejetées automatiquement (chevauchement détecté, pour information) :",
          ...refusees.map((l) => `- ${ligneTexte(l)} — ${l.creneauBloquant ?? ""}`),
        ]
      : []),
  ].join("\n");

  await transport.sendMail({
    to: EMAIL_DIRECTION,
    from: process.env.EMAIL_FROM,
    subject: `Nouvelle demande — ${prof.prenom} ${prof.nom} — ${salle.commune.nom} / ${salle.nom}`,
    text: texte,
    html: htmlNouvelleDemande(params),
  });
}

function htmlNouvelleDemande({ prof, salle, enAttente, refusees }: ParametresNouvelleDemande) {
  const ligne = (l: LigneMail) =>
    `<li style="margin:0 0 6px;">${formatterDateFr(l.date)} · ${formatterHeure(l.heureDebut)}–${formatterHeure(l.heureFin)}</li>`;

  return `
<body style="background:#f4f6f8;padding:32px 0;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0">
    <tr>
      <td align="center">
        <table width="560" border="0" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background:${COULEUR_SLATE};padding:24px;text-align:center;">
              <span style="color:#ffffff;font-size:18px;font-weight:bold;">EMI4M — Nouvelle demande de réservation</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;color:#2C3E50;">
              <p style="margin:0 0 16px;"><strong>${h(prof.prenom)} ${h(prof.nom)}</strong> (${h(prof.email)}) demande à réserver :</p>
              <p style="margin:0 0 20px;"><strong>${h(salle.commune.nom)} — ${h(salle.nom)}</strong></p>
              <p style="margin:0 0 8px;font-weight:bold;">En attente de validation :</p>
              <ul style="margin:0 0 20px;padding-left:20px;">${enAttente.map(ligne).join("")}</ul>
              ${
                refusees.length
                  ? `<p style="margin:0 0 8px;color:${COULEUR_ACCENT};font-weight:bold;">Rejetées automatiquement (pour information) :</p><ul style="margin:0;padding-left:20px;color:#7f8c8d;">${refusees.map(ligne).join("")}</ul>`
                  : ""
              }
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>`;
}

interface ParametresDecision {
  prof: { nom: string; prenom: string; email: string };
  salle: { nom: string; commune: { nom: string } };
  ligne: { date: Date; heureDebut: Date; heureFin: Date };
  motif?: string;
}

export async function envoyerMailDemandeValidee(params: ParametresDecision) {
  const { prof, salle, ligne } = params;
  const transport = creerTransporteur();

  const descriptifCreneau = `${salle.commune.nom} — ${salle.nom}\n${formatterDateFr(ligne.date)} ${formatterHeure(ligne.heureDebut)}–${formatterHeure(ligne.heureFin)}`;

  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    subject: `Réservation validée — ${salle.commune.nom} / ${salle.nom}`,
    text: `Bonjour ${prof.prenom},\n\nVotre demande de réservation a été validée :\n${descriptifCreneau}\n\nÀ bientôt,\nDirection EMI4M`,
    html: htmlDecision({
      couleur: "#27AE60",
      titre: "Votre réservation est validée",
      corps: `<p style="margin:0 0 16px;">Bonjour ${h(prof.prenom)},</p><p style="margin:0 0 20px;">Votre demande de réservation a été validée :</p><p style="margin:0 0 20px;font-weight:bold;">${h(salle.commune.nom)} — ${h(salle.nom)}<br>${formatterDateFr(ligne.date)} · ${formatterHeure(ligne.heureDebut)}–${formatterHeure(ligne.heureFin)}</p>`,
    }),
  });
}

export async function envoyerMailDemandeRefusee(params: ParametresDecision) {
  const { prof, salle, ligne, motif } = params;
  const transport = creerTransporteur();

  const descriptifCreneau = `${salle.commune.nom} — ${salle.nom}\n${formatterDateFr(ligne.date)} ${formatterHeure(ligne.heureDebut)}–${formatterHeure(ligne.heureFin)}`;
  const ligneMotif = motif ? `\nMotif : ${motif}` : "";

  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    subject: `Réservation refusée — ${salle.commune.nom} / ${salle.nom}`,
    text: `Bonjour ${prof.prenom},\n\nVotre demande de réservation a été refusée :\n${descriptifCreneau}${ligneMotif}\n\nDirection EMI4M`,
    html: htmlDecision({
      couleur: "#C0392B",
      titre: "Votre réservation est refusée",
      corps: `<p style="margin:0 0 16px;">Bonjour ${h(prof.prenom)},</p><p style="margin:0 0 20px;">Votre demande de réservation a été refusée :</p><p style="margin:0 0 12px;font-weight:bold;">${h(salle.commune.nom)} — ${h(salle.nom)}<br>${formatterDateFr(ligne.date)} · ${formatterHeure(ligne.heureDebut)}–${formatterHeure(ligne.heureFin)}</p>${motif ? `<p style="margin:0;color:#7f8c8d;">Motif : ${h(motif)}</p>` : ""}`,
    }),
  });
}

export async function envoyerMailReservationAnnulee(params: ParametresDecision) {
  const { prof, salle, ligne, motif } = params;
  const transport = creerTransporteur();

  const descriptifCreneau = `${salle.commune.nom} — ${salle.nom}\n${formatterDateFr(ligne.date)} ${formatterHeure(ligne.heureDebut)}–${formatterHeure(ligne.heureFin)}`;
  const ligneMotif = motif ? `\nMotif : ${motif}` : "";

  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    subject: `Réservation annulée — ${salle.commune.nom} / ${salle.nom}`,
    text: `Bonjour ${prof.prenom},\n\nUne réservation déjà validée vient d'être annulée par la direction :\n${descriptifCreneau}${ligneMotif}\n\nDirection EMI4M`,
    html: htmlDecision({
      couleur: "#7f8c8d",
      titre: "Une réservation validée a été annulée",
      corps: `<p style="margin:0 0 16px;">Bonjour ${h(prof.prenom)},</p><p style="margin:0 0 20px;">Une réservation déjà validée vient d'être annulée par la direction :</p><p style="margin:0 0 12px;font-weight:bold;">${h(salle.commune.nom)} — ${h(salle.nom)}<br>${formatterDateFr(ligne.date)} · ${formatterHeure(ligne.heureDebut)}–${formatterHeure(ligne.heureFin)}</p>${motif ? `<p style="margin:0;color:#7f8c8d;">Motif : ${h(motif)}</p>` : ""}`,
    }),
  });
}

interface CreneauAvecSalle {
  salle: { nom: string; commune: { nom: string } };
  date: Date;
  heureDebut: Date;
  heureFin: Date;
}

// Prévient le prof qu'une réservation DÉJÀ validée a été déplacée par la direction.
export async function envoyerMailReservationModifiee(params: {
  prof: { prenom: string; email: string };
  ancienne: CreneauAvecSalle;
  nouvelle: CreneauAvecSalle;
}) {
  const { prof, ancienne, nouvelle } = params;
  const transport = creerTransporteur();

  const decrire = (c: CreneauAvecSalle) =>
    `${c.salle.commune.nom} — ${c.salle.nom}\n${formatterDateFr(c.date)} ${formatterHeure(c.heureDebut)}–${formatterHeure(c.heureFin)}`;
  const decrireHtml = (c: CreneauAvecSalle) =>
    `${h(c.salle.commune.nom)} — ${h(c.salle.nom)}<br>${formatterDateFr(c.date)} · ${formatterHeure(c.heureDebut)}–${formatterHeure(c.heureFin)}`;

  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    subject: `Réservation modifiée — ${nouvelle.salle.commune.nom} / ${nouvelle.salle.nom}`,
    text: `Bonjour ${prof.prenom},\n\nLa direction a modifié une de vos réservations validées.\n\nAncien créneau :\n${decrire(ancienne)}\n\nNouveau créneau :\n${decrire(nouvelle)}\n\nDirection EMI4M`,
    html: htmlDecision({
      couleur: "#2980B9",
      titre: "Votre réservation a été modifiée",
      corps: `<p style="margin:0 0 16px;">Bonjour ${h(prof.prenom)},</p><p style="margin:0 0 20px;">La direction a modifié une de vos réservations validées.</p><p style="margin:0 0 6px;color:#7f8c8d;">Ancien créneau</p><p style="margin:0 0 20px;text-decoration:line-through;color:#7f8c8d;">${decrireHtml(ancienne)}</p><p style="margin:0 0 6px;color:#7f8c8d;">Nouveau créneau</p><p style="margin:0;font-weight:bold;">${decrireHtml(nouvelle)}</p>`,
    }),
  });
}

interface ParametresBienvenue {
  prof: { nom: string; prenom: string; email: string };
  urlDefinirMotDePasse: string;
}

export async function envoyerMailBienvenue(params: ParametresBienvenue) {
  const { prof, urlDefinirMotDePasse } = params;
  const transport = creerTransporteur();

  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    subject: "Votre compte EMI4M Réservation est prêt",
    text: `Bonjour ${prof.prenom},\n\nLa direction vient de créer votre compte sur l'application de réservation des salles EMI4M (identifiant : ${prof.email}). Définissez votre mot de passe pour activer votre compte :\n${urlDefinirMotDePasse}\n\nCe lien est valable 7 jours et à usage unique. S'il a expiré, cliquez sur « Mot de passe oublié ? » sur la page de connexion pour en recevoir un nouveau.\n\nÀ bientôt,\nDirection EMI4M`,
    html: htmlLienMotDePasse({
      titre: "Bienvenue sur EMI4M Réservation",
      intro: `La direction vient de créer votre compte sur l'application de réservation des salles EMI4M (identifiant : ${h(prof.email)}). Cliquez ci-dessous pour définir votre mot de passe et activer votre compte.`,
      url: urlDefinirMotDePasse,
      libelleBouton: "Définir mon mot de passe",
    }),
  });
}

interface ParametresReinitialisation {
  prof: { prenom: string; email: string };
  urlDefinirMotDePasse: string;
  validite?: string;
}

export async function envoyerMailReinitialisationMotDePasse(params: ParametresReinitialisation) {
  const { prof, urlDefinirMotDePasse, validite = "24h" } = params;
  const transport = creerTransporteur();

  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    subject: "Réinitialisation de votre mot de passe EMI4M",
    text: `Bonjour ${prof.prenom},\n\nVoici votre lien pour définir un nouveau mot de passe :\n${urlDefinirMotDePasse}\n\nCe lien est valable ${validite} et à usage unique. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.\n\nDirection EMI4M`,
    html: htmlLienMotDePasse({
      titre: "Réinitialisation de mot de passe",
      intro: `Bonjour ${h(prof.prenom)}, cliquez ci-dessous pour définir un nouveau mot de passe. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.`,
      url: urlDefinirMotDePasse,
      libelleBouton: "Définir mon mot de passe",
    }),
  });
}

export type MotifAlerteDrive = "expiree" | "dossier_introuvable";

// Alerte envoyée à la direction quand la connexion Google Drive de l'appli ne
// fonctionne plus : sans elle, les profs ne peuvent plus déposer leurs documents.
export async function envoyerMailConnexionDriveInterrompue(params: {
  motif: MotifAlerteDrive;
  urlAdmin: string;
}) {
  const { motif, urlAdmin } = params;
  const transport = creerTransporteur();

  const explication =
    motif === "expiree"
      ? "L'autorisation d'accès à Google Drive a expiré ou a été révoquée."
      : "Le dossier « Documents profs » est introuvable dans Google Drive (supprimé ou déplacé ?).";
  const action =
    motif === "expiree"
      ? "Cliquez sur « Reconnecter » puis choisissez le compte de la direction."
      : "Vérifiez le dossier dans Drive, ou reconnectez le compte depuis la page ci-dessous.";

  await transport.sendMail({
    to: EMAIL_DIRECTION,
    from: process.env.EMAIL_FROM,
    subject: "Action requise : la connexion Google Drive d'EMI4M est interrompue",
    text: `Bonjour,\n\n${explication}\n\nTant que ce n'est pas réglé, les enseignants ne peuvent pas envoyer leurs documents (permis, carte d'identité). ${action}\n\n${urlAdmin}\n\nCe message est envoyé une fois, puis rappelé tous les 3 jours si le problème persiste.\n\nEMI4M Réservation`,
    html: htmlLienMotDePasse({
      titre: "Connexion Google Drive interrompue",
      intro: `${explication} Tant que ce n'est pas réglé, les enseignants ne peuvent pas envoyer leurs documents (permis, carte d'identité). ${action}`,
      url: urlAdmin,
      libelleBouton: "Ouvrir la page Google Drive",
    }),
  });
}

// Alerte ou rappel adressé à la direction (sauvegarde en échec, convention à archiver…),
// avec un bouton vers la page de l'appli concernée.
export async function envoyerAlerteDirection(params: { sujet: string; titre: string; texte: string; url: string; libelleBouton: string }) {
  const transport = creerTransporteur();
  await transport.sendMail({
    to: EMAIL_DIRECTION,
    from: process.env.EMAIL_FROM,
    subject: params.sujet,
    text: `Bonjour,\n\n${params.texte}\n\n${params.url}\n\nEMI4M Réservation`,
    html: htmlLienMotDePasse({ titre: params.titre, intro: h(params.texte).replace(/\n/g, "<br>"), url: params.url, libelleBouton: params.libelleBouton }),
  });
}

function htmlLienMotDePasse({
  titre,
  intro,
  url,
  libelleBouton,
  mention = "Ce lien est valable 24h et à usage unique.",
}: {
  titre: string;
  intro: string;
  url: string;
  libelleBouton: string;
  mention?: string;
}) {
  return `
<body style="background:#f4f6f8;padding:32px 0;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0">
    <tr>
      <td align="center">
        <table width="480" border="0" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background:${COULEUR_SLATE};padding:24px;text-align:center;">
              <span style="color:#ffffff;font-size:18px;font-weight:bold;">${titre}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;color:#2C3E50;">
              <p style="margin:0 0 24px;">${intro}</p>
              <table border="0" cellspacing="0" cellpadding="0" style="margin:0 auto;">
                <tr>
                  <td style="border-radius:6px;background:${COULEUR_ACCENT};">
                    <a href="${url}" target="_blank" style="display:inline-block;padding:12px 28px;color:#ffffff;text-decoration:none;font-weight:bold;">${libelleBouton}</a>
                  </td>
                </tr>
              </table>
              ${mention ? `<p style="margin:24px 0 0;font-size:13px;color:#7f8c8d;">${mention}</p>` : ""}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>`;
}

interface AlerteAbsence {
  nom: string;
  total: number;
}

interface ParametresAlerteAbsences {
  prof: { nom: string; prenom: string };
  classe: string;
  alertes: AlerteAbsence[];
}

export async function envoyerMailAlerteAbsences(params: ParametresAlerteAbsences) {
  const { prof, classe, alertes } = params;
  const transport = creerTransporteur();

  const lignesTexte = alertes.map((a) => `- ${a.nom} : ${a.total} absences injustifiées`).join("\n");
  const lignesHtml = alertes
    .map((a) => `<li style="margin:0 0 6px;"><strong>${h(a.nom)}</strong> — ${a.total} absences injustifiées</li>`)
    .join("");

  await transport.sendMail({
    to: EMAIL_DIRECTION,
    from: process.env.EMAIL_FROM,
    subject: `Alerte assiduité — ${classe} (${alertes.length} élève${alertes.length > 1 ? "s" : ""})`,
    text: `${prof.prenom} ${prof.nom} vient de pointer le cours ${classe}.\n\nSeuil d'absences injustifiées atteint pour :\n${lignesTexte}`,
    html: htmlDecision({
      couleur: "#C0392B",
      titre: "Alerte assiduité",
      corps: `<p style="margin:0 0 16px;">${h(prof.prenom)} ${h(prof.nom)} vient de pointer le cours <strong>${h(classe)}</strong>.</p><p style="margin:0 0 8px;font-weight:bold;">Seuil d'absences injustifiées atteint pour :</p><ul style="margin:0;padding-left:20px;">${lignesHtml}</ul>`,
    }),
  });
}

function htmlDecision({ couleur, titre, corps }: { couleur: string; titre: string; corps: string }) {
  return `
<body style="background:#f4f6f8;padding:32px 0;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0">
    <tr>
      <td align="center">
        <table width="480" border="0" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background:${couleur};padding:24px;text-align:center;">
              <span style="color:#ffffff;font-size:18px;font-weight:bold;">${titre}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;color:#2C3E50;">${corps}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>`;
}

// Rappel des bulletins CHAM : annonce le 15 (à tous les profs), relance 4 jours après
// (seulement à ceux dont des bulletins ne sont pas encore signés).
export async function envoyerMailRappelBulletins(params: {
  prof: { prenom: string; email: string };
  periode: string; // « 1er trimestre 2026/2027 »
  type: "OUVERTURE" | "RELANCE";
  aRemplir: string[]; // « MARTIN Léa — Piano »
  url: string;
}) {
  const { prof, periode, type, aRemplir, url } = params;
  const transport = creerTransporteur();
  const echapper = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const intro =
    type === "OUVERTURE"
      ? `C'est le moment de remplir les bulletins CHAM du ${periode}.`
      : `Petit rappel : certains de vos bulletins CHAM du ${periode} ne sont pas encore signés.`;
  const consigne =
    aRemplir.length > 0
      ? "Il vous reste à remplir et signer :"
      : "Si vous suivez des élèves CHAM, ajoutez-les dans l'appli (page « Bulletins CHAM ») puis remplissez et signez leur bulletin.";

  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    subject: type === "OUVERTURE" ? `Bulletins CHAM — ${periode}` : `Rappel : bulletins CHAM à signer — ${periode}`,
    text: `Bonjour ${prof.prenom},\n\n${intro}\n\n${consigne}\n${aRemplir.map((l) => `- ${l}`).join("\n")}\n\n${url}\n\nDirection EMI4M`,
    html: htmlLienMotDePasse({
      titre: type === "OUVERTURE" ? "Bulletins CHAM à remplir" : "Rappel : bulletins CHAM",
      intro: `Bonjour ${echapper(prof.prenom)},<br><br>${echapper(intro)}<br><br>${echapper(consigne)}${
        aRemplir.length ? `<ul style="margin:8px 0 0;padding-left:20px;">${aRemplir.map((l) => `<li>${echapper(l)}</li>`).join("")}</ul>` : ""
      }`,
      url,
      libelleBouton: "Ouvrir les bulletins",
      mention: "",
    }),
  });
}

// Document à lire et signer : annonce à la publication (ou à une nouvelle version), puis
// relance une semaine après pour ceux qui n'ont pas encore signé.
export async function envoyerMailDocumentASigner(params: {
  prof: { prenom: string; email: string };
  titre: string;
  type: "PUBLICATION" | "NOUVELLE_VERSION" | "RELANCE";
  url: string;
}) {
  const { prof, titre, type, url } = params;
  const transport = creerTransporteur();
  const echapper = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const intro = {
    PUBLICATION: `Un nouveau document est à lire et à signer dans l'appli : « ${titre} ».`,
    NOUVELLE_VERSION: `Le document « ${titre} » a été mis à jour : merci de lire la nouvelle version et de la signer.`,
    RELANCE: `Petit rappel : vous n'avez pas encore signé le document « ${titre} ».`,
  }[type];
  const consigne = "Ouvrez-le depuis la page « Sécurité », lisez-le, puis signez avec le doigt ou la souris. Cela prend deux minutes.";

  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    subject: type === "RELANCE" ? `Rappel : document à signer — ${titre}` : `Document à lire et signer — ${titre}`,
    text: `Bonjour ${prof.prenom},

${intro}

${consigne}

${url}

Direction EMI4M`,
    html: htmlLienMotDePasse({
      titre: type === "RELANCE" ? "Rappel : document à signer" : "Document à lire et signer",
      intro: `Bonjour ${echapper(prof.prenom)},<br><br>${echapper(intro)}<br><br>${echapper(consigne)}`,
      url,
      libelleBouton: "Lire et signer",
      mention: "",
    }),
  });
}

// Le bulletin CHAM d'un élève, envoyé à sa famille avec le PDF en pièce jointe. Les
// réponses arrivent à la direction.
export async function envoyerMailBulletinFamille(params: {
  email: string;
  contenu: { sujet: string; titre: string; paragraphes: string[]; nomFichier: string };
  pdf: Uint8Array;
}) {
  const { email, contenu, pdf } = params;
  const transport = creerTransporteur();
  const corps = contenu.paragraphes
    .map((p, i) => `<p style="margin:${i === contenu.paragraphes.length - 1 ? "0" : "0 0 16px"};">${h(p).replace(/\n/g, "<br>")}</p>`)
    .join("");

  const resultat = await transport.sendMail({
    to: email,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: contenu.sujet,
    text: contenu.paragraphes.join("\n\n"),
    html: htmlDecision({ couleur: COULEUR_SLATE, titre: h(contenu.titre), corps }),
    attachments: [{ filename: contenu.nomFichier, content: Buffer.from(pdf), contentType: "application/pdf" }],
  });
  if (resultat.rejected.filter(Boolean).length > 0) throw new Error(`Adresse refusée : ${email}`);
}

// Devis ou facture envoyé au client avec le PDF en pièce jointe ; le texte est celui relu
// (et modifié si besoin) par la direction, la réponse revient à l'adresse de la direction.
export async function envoyerMailDocument(params: { a: string; sujet: string; message: string; pdf: Uint8Array; nomFichier: string }) {
  const transport = creerTransporteur();
  await transport.sendMail({
    to: params.a,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: params.sujet,
    text: params.message,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#2C3E50;">${h(params.message).replace(/\n/g, "<br>")}</div>`,
    attachments: [{ filename: params.nomFichier, content: Buffer.from(params.pdf), contentType: "application/pdf" }],
  });
}

// Déclaration SACEM d'une représentation, en pièce jointe, à la boîte de la direction.
export async function envoyerMailDeclarationSacem(params: { sujet: string; texte: string; url: string; pdf: Uint8Array; nomFichier: string }) {
  const transport = creerTransporteur();
  await transport.sendMail({
    to: EMAIL_DIRECTION,
    from: process.env.EMAIL_FROM,
    subject: params.sujet,
    text: `Bonjour,\n\n${params.texte}\n\n${params.url}\n\nEMI4M Réservation`,
    html: htmlLienMotDePasse({
      titre: "Déclaration SACEM",
      intro: h(params.texte).replace(/\n/g, "<br>"),
      url: params.url,
      libelleBouton: "Compléter ou renvoyer",
      mention: "La déclaration est en pièce jointe et rangée dans le Drive (Déclarations SACEM).",
    }),
    attachments: [{ filename: params.nomFichier, content: Buffer.from(params.pdf), contentType: "application/pdf" }],
  });
}

// Contrats et avenants des profs : lien de signature envoyé à la présidence (sans compte dans
// l'appli), valable pour tous les documents en attente.
export async function envoyerMailPresidenceContrats(params: { email: string; nom: string; nombre: number; url: string; jours: number }) {
  const { email, nom, nombre, url, jours } = params;
  const transport = creerTransporteur();
  const quoi = nombre > 1 ? `${nombre} contrats ou avenants de profs sont à signer` : "Un contrat ou avenant de prof est à signer";
  const consigne = `Ouvrez le lien sur votre téléphone ou votre ordinateur : vous pouvez lire chaque document, puis parapher et signer avec le doigt ou la souris. Le lien est valable ${jours} jours.`;
  await transport.sendMail({
    to: email,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: `EMI4M — ${quoi}`,
    text: `Bonjour ${nom},\n\n${quoi} pour l'EMI4M.\n\n${consigne}\n\n${url}\n\nLa direction de l'EMI4M`,
    html: htmlLienMotDePasse({
      titre: "Contrats à signer",
      intro: `Bonjour ${h(nom)},<br><br>${h(quoi)} pour l'EMI4M.<br><br>${h(consigne)}`,
      url,
      libelleBouton: "Lire et signer",
      mention: "Ce lien est personnel : ne le transférez pas.",
    }),
  });
}

// Contrat signé par la présidence : envoyé au prof (PDF joint) pour qu'il le signe à son tour
// dans l'appli.
export async function envoyerMailContratAuProf(params: {
  prof: { prenom: string; email: string };
  titre: string;
  url: string;
  pdf: Uint8Array;
  nomFichier: string;
}) {
  const { prof, titre, url, pdf, nomFichier } = params;
  const transport = creerTransporteur();
  const consigne = "Il est joint à ce mail, déjà signé par la présidence. Pour le signer à votre tour, ouvrez la page « Mes contrats » de l'appli : relisez-le, paraphez et signez avec le doigt. Vous recevrez ensuite votre exemplaire signé par les deux.";
  const resultat = await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: `À signer — ${titre}`,
    text: `Bonjour ${prof.prenom},\n\nVotre document « ${titre} » est prêt.\n\n${consigne}\n\n${url}\n\nLa direction de l'EMI4M`,
    html: htmlLienMotDePasse({
      titre: "Votre contrat à signer",
      intro: `Bonjour ${h(prof.prenom)},<br><br>Votre document « ${h(titre)} » est prêt.<br><br>${h(consigne)}`,
      url,
      libelleBouton: "Signer dans l'appli",
      mention: "",
    }),
    attachments: [{ filename: nomFichier, content: Buffer.from(pdf), contentType: "application/pdf" }],
  });
  if (resultat.rejected.filter(Boolean).length > 0) throw new Error(`Adresse refusée : ${prof.email}`);
}

// Boîte à idées : la direction a répondu ou fait avancer l'idée d'un prof.
export async function envoyerMailSuiteIdee(params: { prof: { prenom: string; email: string }; titre: string; statut: string; reponse: string | null; url: string }) {
  const { prof, titre, statut, reponse, url } = params;
  const transport = creerTransporteur();
  const intro = `Votre idée « ${titre} » est maintenant : ${statut}.`;
  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: `Boîte à idées — ${titre} : ${statut}`,
    text: `Bonjour ${prof.prenom},\n\n${intro}${reponse ? `\n\nRéponse de la direction :\n${reponse}` : ""}\n\n${url}\n\nLa direction de l'EMI4M`,
    html: htmlLienMotDePasse({
      titre: "Boîte à idées",
      intro: `Bonjour ${h(prof.prenom)},<br><br>${h(intro)}${reponse ? `<br><br><strong>Réponse de la direction :</strong><br>${h(reponse).replace(/\n/g, "<br>")}` : ""}`,
      url,
      libelleBouton: "Voir mes idées",
      mention: "",
    }),
  });
}

// Demande de matériel : la direction a répondu ou fait avancer la demande d'un prof.
export async function envoyerMailSuiteDemandeMateriel(params: { prof: { prenom: string; email: string }; titre: string; statut: string; reponse: string | null; url: string }) {
  const { prof, titre, statut, reponse, url } = params;
  const transport = creerTransporteur();
  const intro = `Votre demande de matériel « ${titre} » est maintenant : ${statut}.`;
  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: `Demande de matériel — ${titre} : ${statut}`,
    text: `Bonjour ${prof.prenom},\n\n${intro}${reponse ? `\n\nRéponse de la direction :\n${reponse}` : ""}\n\n${url}\n\nLa direction de l'EMI4M`,
    html: htmlLienMotDePasse({
      titre: "Demande de matériel",
      intro: `Bonjour ${h(prof.prenom)},<br><br>${h(intro)}${reponse ? `<br><br><strong>Réponse de la direction :</strong><br>${h(reponse).replace(/\n/g, "<br>")}` : ""}`,
      url,
      libelleBouton: "Voir mes demandes",
      mention: "",
    }),
  });
}

// Santé au travail : la direction transmet au salarié la convocation reçue du service.
export async function envoyerMailConvocationVisite(params: {
  salarie: { prenom: string; email: string };
  visite: string; // « visite périodique »
  quand: string; // « mardi 3 décembre 2026 à 14h30 »
  lieu: string | null;
  organisme: string | null;
  url: string;
}) {
  const { salarie, visite, quand, lieu, organisme, url } = params;
  const transport = creerTransporteur();
  const phrase = `Vous êtes convoqué(e) à une ${visite} de santé au travail le ${quand}${lieu ? `, ${lieu}` : ""}${organisme ? ` (${organisme})` : ""}.`;
  const consigne = "Le temps de la visite compte comme du temps de travail. Si vous ne pouvez pas vous y rendre, prévenez la direction au plus vite pour qu'elle demande une autre date.";
  const resultat = await transport.sendMail({
    to: salarie.email,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: `Convocation — ${visite} le ${quand}`,
    text: `Bonjour ${salarie.prenom},\n\n${phrase}\n\n${consigne}\n\n${url}\n\nLa direction de l'EMI4M`,
    html: htmlLienMotDePasse({
      titre: "Visite de santé au travail",
      intro: `Bonjour ${h(salarie.prenom)},<br><br><strong>${h(phrase)}</strong><br><br>${h(consigne)}`,
      url,
      libelleBouton: "Voir dans l'appli",
      mention: "",
    }),
  });
  if (resultat.rejected.filter(Boolean).length > 0) throw new Error(`Adresse refusée : ${salarie.email}`);
}

// Mutuelle APICIL : rappel au salarié de ce qui manque encore à son dossier.
export async function envoyerMailRelanceMutuelle(params: {
  prof: { prenom: string; email: string };
  reste: string[];
  delai: string; // « avant le … » ou « dès que possible »
  url: string;
}) {
  const { prof, reste, delai, url } = params;
  const transport = creerTransporteur();
  const intro = `Votre dossier de mutuelle d'entreprise (APICIL, au 1er janvier 2027) n'est pas encore complet. Il manque :`;
  const consigne = `Tout se fait depuis la page « Ma mutuelle » de l'appli, sur votre téléphone : vous pouvez signer avec le doigt, ou déposer le document papier que vous avez rempli et signé à la main (PDF ou photos), puis photographier vos justificatifs. Merci de compléter votre dossier ${delai}.`;
  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: "Rappel : votre dossier mutuelle APICIL",
    text: `Bonjour ${prof.prenom},

${intro}
${reste.map((r) => `- ${r}`).join("\n")}

${consigne}

${url}

Direction EMI4M`,
    html: htmlLienMotDePasse({
      titre: "Votre dossier mutuelle",
      intro: `Bonjour ${h(prof.prenom)},<br><br>${h(intro)}<ul>${reste.map((r) => `<li>${h(r)}</li>`).join("")}</ul>${h(consigne)}`,
      url,
      libelleBouton: "Compléter mon dossier",
      mention: "",
    }),
  });
}

// Mutuelle APICIL : le volet 2 (ayants droit, options) est à compléter et signer dans l'appli.
export async function envoyerMailVolet2(params: { prof: { prenom: string; email: string }; url: string }) {
  const { prof, url } = params;
  const transport = creerTransporteur();
  const intro =
    "Le formulaire APICIL pour couvrir vos enfants ou votre conjoint (volet 2) est prêt dans l'appli, page « Ma mutuelle ». Il se complète et se signe en ligne, sans rien imprimer.";
  const aPrevoir = [
    "les nom, date et lieu de naissance et n° de sécurité sociale des personnes à couvrir",
    "votre RIB, pour l'IBAN et le BIC : APICIL prélève cette cotisation directement sur votre compte",
    "une photo de votre pièce d'identité, recto et verso",
    "l'attestation de droits ameli de chaque personne à couvrir",
    "pour un enfant de 16 ans ou plus, son certificat de scolarité ou de formation",
  ];
  const fin = "Merci de le faire dès que possible, pour que la couverture commence au 1er janvier 2027. Vous pouvez enregistrer et revenir plus tard.";
  await transport.sendMail({
    to: prof.email,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: "Mutuelle APICIL : volet 2 à compléter et à signer en ligne",
    text: `Bonjour ${prof.prenom},

${intro}

À prévoir :
${aPrevoir.map((r) => `- ${r}`).join("\n")}

${fin}

${url}

Direction EMI4M`,
    html: htmlLienMotDePasse({
      titre: "Votre volet 2 de mutuelle",
      intro: `Bonjour ${h(prof.prenom)},<br><br>${h(intro)}<br><br>À prévoir :<ul>${aPrevoir.map((r) => `<li>${h(r)}</li>`).join("")}</ul>${h(fin)}`,
      url,
      libelleBouton: "Compléter et signer",
      mention: "",
    }),
  });
}

// Bulletin de paie envoyé par la direction au salarié, en pièce jointe.
export async function envoyerMailBulletinPaie(params: { salarie: { prenom: string; email: string }; libelleMois: string; url: string; pdf: Uint8Array; nomFichier: string }) {
  const { salarie, libelleMois, url, pdf, nomFichier } = params;
  const transport = creerTransporteur();
  const consigne = "Il est joint à ce mail. Vous retrouvez aussi tous vos bulletins dans l'appli, page « Mes bulletins de paie ».";
  const resultat = await transport.sendMail({
    to: salarie.email,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: `Votre bulletin de paie de ${libelleMois}`,
    text: `Bonjour ${salarie.prenom},\n\nVoici votre bulletin de paie de ${libelleMois}.\n\n${consigne}\n\n${url}\n\nLa direction de l'EMI4M`,
    html: htmlLienMotDePasse({
      titre: "Votre bulletin de paie",
      intro: `Bonjour ${h(salarie.prenom)},<br><br>Voici votre bulletin de paie de ${h(libelleMois)}.<br><br>${h(consigne)}`,
      url,
      libelleBouton: "Mes bulletins de paie",
      mention: "Document personnel : ne le transférez pas.",
    }),
    attachments: [{ filename: nomFichier, content: Buffer.from(pdf), contentType: "application/pdf" }],
  });
  if (resultat.rejected.filter(Boolean).length > 0) throw new Error(`Adresse refusée : ${salarie.email}`);
}

// Attestation de travail envoyée par la direction au salarié ou à l'ancien salarié, en
// pièce jointe. Les réponses arrivent à la direction.
export async function envoyerMailAttestationTravail(params: { a: string; prenom: string; message: string; pdf: Uint8Array; nomFichier: string }) {
  const transport = creerTransporteur();
  const texte = `Bonjour ${params.prenom},\n\n${params.message}\n\nLa direction de l'EMI4M`;
  const resultat = await transport.sendMail({
    to: params.a,
    cc: EMAIL_DIRECTION,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: "Votre attestation de travail",
    text: texte,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:${COULEUR_SLATE};">${h(texte).replace(/\n/g, "<br>")}</div>`,
    attachments: [{ filename: params.nomFichier, content: Buffer.from(params.pdf), contentType: "application/pdf" }],
  });
  if (resultat.rejected.filter(Boolean).length > 0) throw new Error(`Adresse refusée : ${params.a}`);
}

// Mail au cabinet de paie (arrêt de travail, départ), relu et envoyé par la direction depuis
// l'appli : copie à la boîte de la direction, réponses vers elle.
export async function envoyerMailCabinet(params: { a: string; sujet: string; message: string; pieces: { nomFichier: string; pdf: Uint8Array }[] }) {
  const transport = creerTransporteur();
  const resultat = await transport.sendMail({
    to: params.a,
    cc: EMAIL_DIRECTION,
    from: process.env.EMAIL_FROM,
    replyTo: EMAIL_DIRECTION,
    subject: params.sujet,
    text: params.message,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#2C3E50;">${h(params.message).replace(/\n/g, "<br>")}</div>`,
    attachments: params.pieces.map((p) => ({ filename: p.nomFichier, content: Buffer.from(p.pdf), contentType: "application/pdf" })),
  });
  if (resultat.rejected.filter(Boolean).length > 0) throw new Error(`Adresse refusée : ${params.a}`);
}
