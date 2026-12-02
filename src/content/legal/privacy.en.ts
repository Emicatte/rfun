import type { LegalDoc } from "./types";

export const PRIVACY_EN: LegalDoc = {
  title: "Privacy Notice",
  effective: "Effective 2 December 2026",
  intro: [
    "This notice explains what personal data Rfun processes, why, who receives it, how long it is kept and how you can exercise your rights. It covers the Rfun portal at www.rfun.io, the games published on it, SCRAPLINE and Rfun Studio. It is information for you: accepting the Terms of Service is a separate step, and we do not ask for your consent where the law does not require it.",
  ],
  sections: [
    {
      title: "1. Who is responsible",
      body: [
        "The controller of your personal data is RPagos Sociedad de Responsabilidad Limitada (RPagos S.R.L.), cédula jurídica 3-102-935131, registered office at Edificio Latitud Norte, 3rd floor (offices of Quatro Legal), 400 m north of Construplaza, Guachipelín, San Rafael, Escazú, San José, Costa Rica.",
        "For any privacy question or request, write to stefano@rpagos.com.",
      ],
    },
    {
      title: "2. The portal and its games",
      body: [
        "You can use the portal without an account. When you visit it:",
        {
          list: [
            "our hosting provider processes technical data needed to deliver the pages, such as your IP address, browser type and the pages requested, and keeps it in its logs for a limited time;",
            'if you choose a language, a "lang" cookie remembers it for one year;',
            "games keep scores and progress in your browser's local storage, on your device; we do not receive them;",
            "games made by Game Surge Studios contact the studio's service (Google Firebase) to check whether the game is available, and send it the play time under a random identifier created for your device. The studio receives and handles this data. Other analytics requests that some games try to make are blocked by the portal.",
          ],
        },
        "We do not use analytics, advertising or tracking cookies on the portal.",
      ],
    },
    {
      title: "3. SCRAPLINE",
      body: [
        "SCRAPLINE runs on its own site. To set up a multiplayer match, connection details pass through our servers (hosting provider and cache). The match then runs directly between the players' browsers, so the players in a match can see each other's network address (IP address).",
      ],
    },
    {
      title: "4. Rfun Studio",
      body: [
        "Rfun Studio needs an account. We process:",
        {
          list: [
            "account data: e-mail address, display name, password (stored only as an Argon2id hash), language;",
            "the acceptance of the Terms of Service: version, date and time, and IP address;",
            "your content: prompts, uploaded images and videos (which may show other people), generated outputs, collections and projects;",
            'for "Replace people": your confirmation that you have the rights and the consent of the people shown, with its version and time;',
            "usage data: generation history, models and settings used, the cost charged by the provider, credit balance and movements;",
            "security data: IP address and browser of each session, records of security events (such as sign-up, password changes and resets, and account deletion), and request counters used to stop abuse.",
          ],
        },
        "Rfun Studio uses only cookies needed for the service or set at your request: a session cookie (30 days from your last visit, at most 90), a security token against forged requests (30 days), a language cookie and a cookie that remembers whether the side panel is open (one year each). It uses no analytics or advertising cookies.",
        "We do not use your photos to recognize or identify anyone, and we do not create face templates. The AI providers process the images you submit to produce the result you ask for.",
      ],
    },
    {
      title: "5. Why we use your data",
      body: [
        "Where the law asks us to state a legal basis (for example the EU General Data Protection Regulation), we rely on:",
        {
          list: [
            "performing our contract with you: to provide the portal, the games and Rfun Studio, to run your generations, keep your library and send service e-mails such as address confirmation and password reset;",
            "our legitimate interests: to keep Rfun secure, prevent abuse and fraud, apply the beta limits, handle reports and prove that the Terms were accepted;",
            "legal obligations: to respond to authorities and to keep the records the law requires.",
          ],
        },
        "We do not sell personal data, do not use it for advertising and do not use your content to train AI models. Our automatic checks can refuse a prompt; they do not take decisions with legal effects about you.",
      ],
    },
    {
      title: "6. Who receives your data",
      body: [
        "We share personal data only with the service providers that run Rfun for us, and only as needed for that purpose:",
        {
          list: [
            "Vercel (hosting of the portal, the games, SCRAPLINE and Rfun Studio; logs);",
            "Neon (Rfun Studio database), Upstash (cache and request counters), Cloudflare R2 (storage of Rfun Studio images and videos);",
            "Google, through the Gemini API, and fal.ai together with the companies whose models fal.ai runs: they receive the prompts, images and videos needed for each generation you request with their models;",
            "our e-mail delivery provider, to send service e-mails.",
          ],
        },
        "Under their terms, the AI providers may keep prompts, inputs and outputs for a limited period: fal.ai keeps them for up to 90 days by default; Google keeps them to monitor abuse and, depending on the service tier, may use them to improve its products, in which case authorized reviewers may read them. Images used with fal.ai models are uploaded to fal.ai's storage to be processed.",
        "Game Surge Studios receives the data described in section 2 for its games. We may also disclose data to authorities or courts when the law requires it.",
      ],
    },
    {
      title: "7. International transfers",
      body: [
        "Vercel, Google, fal.ai, Cloudflare, Neon and Upstash are companies based in the United States. Our application and the Rfun Studio database are set up in the European Union (Frankfurt), but your data may also be processed in the United States and in other countries where these providers operate, under their terms and safeguards.",
      ],
    },
    {
      title: "8. How long we keep data",
      body: [
        {
          list: [
            "Rfun Studio account: until you delete it; the account is then anonymized.",
            "Prompts: until you delete your account.",
            "Images and videos: until you delete them or your account; they are then removed from our storage within 8 days.",
            "Sessions: they expire 30 days after your last visit and at most after 90 days. The IP address and browser of a session are erased when you delete your account, and in any case 12 months after the session ends.",
            "Records of security events and of the acceptance of the Terms: kept as long as the account exists and after its anonymization, without the IP address after 12 months.",
            "Credit movements: kept without your identity after the account is anonymized, for accounting.",
            "Request counters: they expire automatically within hours.",
            "Hosting logs and copies held by the AI providers: for the periods set by those providers, as described in section 6.",
            "Data in your browser (game progress, language): until you clear it.",
          ],
        },
      ],
    },
    {
      title: "9. Your rights",
      body: [
        "Depending on the law that applies to you, you have the right to access your data, to have it corrected or deleted, to object to or restrict its processing, to receive it in a portable format, and to withdraw any consent you gave.",
        "In Rfun Studio you can see and edit your profile, download and delete your content and delete your account from Settings. For anything else, write to stefano@rpagos.com from the e-mail address of your account, or tell us how to verify that the request is yours. We answer access, correction and deletion requests within 5 business days where Costa Rican law applies, and in any case within one month.",
        "You can complain to a data protection authority: in Costa Rica, the Agencia de Protección de Datos de los Habitantes (PRODHAB); in the European Union, the authority of the country where you live (in Italy, the Garante per la protezione dei dati personali).",
      ],
    },
    {
      title: "10. Children",
      body: [
        "Rfun is for people aged 18 or over. We do not knowingly collect data about minors. If we learn that an account belongs to a minor, we close it and delete its data.",
      ],
    },
    {
      title: "11. Security",
      body: [
        "We protect data with encrypted connections, hashed passwords, secure session cookies with protection against forged requests, private storage of images and videos served through links that expire, limits on requests, and provider keys that never reach your browser. No system is completely secure; if a breach affects you, we will tell you as the law requires.",
      ],
    },
    {
      title: "12. Changes to this notice",
      body: [
        "We update this notice when Rfun or the law changes and publish the new version here with its effective date. If a change is important, we also tell Rfun Studio users by e-mail or in Rfun Studio.",
      ],
    },
  ],
};
