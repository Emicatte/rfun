import type { LegalDoc } from "./types";

export const TERMS_EN: LegalDoc = {
  title: "Terms of Service",
  effective: "Effective 3 December 2026",
  intro: [
    "These terms govern your use of Rfun. Please read them before using Rfun. By using the Rfun portal or its games you agree to these terms; when you create a Rfun Studio account you accept them expressly.",
  ],
  sections: [
    {
      title: "1. Who we are",
      body: [
        'Rfun is operated by RPagos Sociedad de Responsabilidad Limitada (RPagos S.R.L., "we", "us"), a limited liability company registered in Costa Rica with cédula jurídica 3-102-935131. Registered office: Edificio Latitud Norte, 3rd floor (offices of Quatro Legal), 400 m north of Construplaza, Guachipelín, San Rafael, Escazú, San José, Costa Rica.',
        "Contact: stefano@rpagos.com. More details are on the company information page: https://www.rfun.io/legal/company",
      ],
    },
    {
      title: "2. What these terms cover",
      body: [
        '"Rfun" means all of the following, which we operate:',
        {
          list: [
            "the Rfun portal at www.rfun.io, where you discover and play browser games and open our other products;",
            "the browser games published on the portal, including games made by other studios, which are named on each game's page;",
            "SCRAPLINE, a multiplayer browser game that runs on its own site and is launched from the portal;",
            "Rfun Studio, a studio for creating images and videos with artificial intelligence (AI), which runs on its own site (rframe.vercel.app) with its own account.",
          ],
        },
        "These terms are the only terms of the portal, the games and SCRAPLINE. Rfun Studio shows these same terms. Our Privacy Notice explains how we handle personal data; it informs you and is not a contract you have to accept.",
      ],
    },
    {
      title: "3. Who can use Rfun",
      body: [
        "Rfun is for adults. You must be at least 18 years old and able to enter into a binding contract where you live. If we learn that a user is under 18, we close the account and delete its data.",
        "Some features, games or AI models may not be available in every country, on every device or in every browser.",
      ],
    },
    {
      title: "4. The portal and the games",
      body: [
        "You can browse the portal and play its games without an account. Games played inside the portal run in your browser; scores and progress are kept in your browser's storage, so they are lost if you clear site data or change browser or device. We do not guarantee that progress is kept.",
        "Each game's page says which devices it supports. SCRAPLINE needs a computer with a keyboard and mouse. A SCRAPLINE match is hosted by the browser of the player who creates the arena, so the match ends when that player leaves.",
        "Games made by Game Surge Studios check with their studio whether the game is available and report play time to it (see the Privacy Notice). The studio can make one of its games temporarily unavailable.",
        "Rfun does not sell anything inside the games, does not take payments and does not show advertising.",
        "There is no money to win on Rfun. No game pays out money or prizes of monetary value, and you cannot bet money or anything of value in any game. Scores, wins, rankings and progress never give you cash, gift cards, cryptocurrency, vouchers or anything else that can be exchanged for money. The only thing Rfun may give you is credits, which you can use only to play or create more on Rfun (section 7).",
      ],
    },
    {
      title: "5. Rfun Studio",
      body: [
        'Rfun Studio lets you generate images from text, edit images with reference images and written instructions, generate short videos from text, from an image or between a first and a last frame, and replace the people in a video of yours with people from photos you upload ("Replace people"). Your results are kept in your library, where you can organize, download and delete them.',
        "Results are produced by AI models of third-party providers, currently Google (Gemini API) and fal.ai together with the companies whose models fal.ai runs. The model used is shown before you generate.",
      ],
    },
    {
      title: "6. Your Rfun Studio account",
      body: [
        "To use Rfun Studio you need an account with a valid e-mail address and a password, and you must confirm the e-mail address before generating. Keep your password secret and do not share your account. You are responsible for what happens in your account. If you think someone else has used it, change your password and tell us at stefano@rpagos.com.",
        "You can delete your account at any time from Settings. Section 13 explains what happens to your content.",
      ],
    },
    {
      title: "7. Free beta, credits and limits",
      body: [
        "Rfun Studio is in a free beta. While the beta lasts:",
        {
          list: [
            "generating costs you nothing and does not use credits;",
            "each person has a daily allowance, and there is an overall daily limit for all users; video has a maximum resolution; a request that does not fit is refused, not charged;",
            "nothing can be bought, and no payment details are requested.",
          ],
        },
        "Your account may show a credit balance, for example the welcome credits added when you confirm your e-mail address. Credits are an allowance to use Rfun, to play or create more, and nothing else. They have no monetary value, cannot be bought, sold, transferred, withdrawn or exchanged for money or prizes, and are not refunded or paid out when an account is closed. They do not expire today; if that changes, we will tell you in advance.",
        "When a generation uses credits, the cost is shown before you start, and only results that are delivered are charged; if a generation fails, its credits are released automatically.",
        "We may change the models, features, allowances and limits of the beta, or end the beta. If we introduce paid features, we will show prices and conditions before any purchase and update these terms first.",
      ],
    },
    {
      title: "8. Generations that fail or are refused",
      body: [
        "A generation can fail, take longer than expected, be refused by our checks or by the provider's safety systems, or give a result that does not match your request. We may retry a generation automatically. A generation that fails or is refused is not charged. We do not guarantee any particular result.",
      ],
    },
    {
      title: "9. Your content",
      body: [
        '"Inputs" are the prompts, images and videos you submit; "outputs" are the results generated for you.',
        {
          list: [
            "You keep the rights you have in your inputs. You give us a non-exclusive, worldwide, royalty-free licence to store, process, send to the AI provider of the model you choose and show your inputs and outputs, only to provide Rfun to you, to keep it safe and to meet legal obligations, for as long as they are stored.",
            "You confirm that you have all the rights and permissions needed for your inputs, including the consent of every identifiable person they show.",
            "We do not claim ownership of your outputs. You may use them for any lawful purpose, including commercial purposes, subject to these terms, the providers' terms and the law.",
            "We do not promise that outputs are protected by copyright or any other right, that they are unique, or that they do not infringe the rights of others. Providers may generate similar outputs for other people. Check an output before you use it.",
            "We do not use your inputs or outputs to train AI models. How the AI providers handle them is explained in the Privacy Notice.",
          ],
        },
      ],
    },
    {
      title: "10. Replace people and images of real people",
      body: [
        'Before you use "Replace people", or any feature with images of real people, you must:',
        {
          list: [
            "own the video and photos, or have the right to use and edit them;",
            "have the consent of every identifiable person who appears in the video and in the photos, for this use;",
            "not use images of anyone under 18;",
            "not create sexual or intimate content, and not use the result to deceive, harass, defame or impersonate anyone.",
          ],
        },
        'Before each "Replace people" generation you must confirm these points; we record the confirmation with the generation. We do not check the consent of the people shown: you are responsible for it.',
        "Outputs may contain invisible watermarks (such as Google's SynthID) and metadata that say they were made with AI. Do not remove or alter them. When you share an output that shows real people or events and could be taken as authentic, say that it was made or altered with AI.",
      ],
    },
    {
      title: "11. What you must not do",
      body: [
        "Do not use Rfun to create, upload, share or play with content or behaviour that:",
        {
          list: [
            "involves the sexual abuse or exploitation of minors, or sexualizes minors in any way;",
            "is sexually explicit or pornographic, or shows intimate images of a real person;",
            "harasses, threatens, bullies or promotes violence, terrorism or hatred against people or groups;",
            "impersonates a real person or presents AI-generated media as authentic in order to deceive, including about elections or public events;",
            "infringes copyright, trademarks, image or personality rights, or privacy, or reveals other people's personal data without a legal basis;",
            "is otherwise illegal where you are or where it is published.",
          ],
        },
        "Also do not:",
        {
          list: [
            "get around our safety measures, the providers' safety systems, the beta limits or the age requirement, for example by opening several accounts;",
            "access Rfun with bots, scrapers or other automated means outside the normal user interface, or overload or interfere with it;",
            "cheat, exploit bugs or disrupt other players in multiplayer games;",
            "copy, reverse engineer or resell Rfun, the games or the AI services behind Rfun Studio;",
            "use outputs to develop or train AI models that compete with the models used to create them;",
            "distribute malware, spam or fraudulent content.",
          ],
        },
        "Your use of Rfun Studio must also comply with the usage policies of the AI providers, including the Google Generative AI Prohibited Use Policy (https://policies.google.com/terms/generative-ai/use-policy) and the fal.ai terms and acceptable use policy (https://fal.ai/terms).",
      ],
    },
    {
      title: "12. Reports and moderation",
      body: [
        'Anyone can report content or behaviour on Rfun that they believe is illegal or against these terms by writing to stefano@rpagos.com with the subject "Report". Include the link to the content or the account, the reason, and how to contact you.',
        "We review reports and act on them with priority when they concern minors or intimate images shared without consent; we act on valid requests to remove intimate images shared without consent within 48 hours. We may remove content, refuse prompts, limit features, or suspend or close accounts. We tell the person concerned what we decided and why, unless the law or safety prevents it, and they can reply to the same address to contest the decision. We report content to the competent authorities when the law requires it.",
        "Our automatic checks on prompts and the providers' safety systems can refuse a generation. These checks are not perfect, and their absence does not mean that content is allowed.",
      ],
    },
    {
      title: "13. Suspension and closure",
      body: [
        "You can stop using Rfun at any time and delete your Rfun Studio account from Settings. When you delete it, we erase your prompts, anonymize the account and delete your images and videos from our storage within 8 days; any credits lapse.",
        "We may suspend or close an account, or restrict access to Rfun, if you break these terms, if the law or an authority requires it, or to protect other users, third parties or Rfun. We give notice and our reasons where reasonable, and act immediately in serious cases. If we close Rfun Studio or your account for a reason other than your breach of these terms, we will give you reasonable notice, normally at least 30 days, so that you can download your content.",
      ],
    },
    {
      title: "14. Other services",
      body: [
        "Rfun relies on other companies to work, including hosting and storage providers and the AI providers named above, and it links to and launches sites and games made by others. Their services are subject to their own terms. We are responsible for Rfun as described in these terms, but not for websites or services that we do not operate.",
      ],
    },
    {
      title: "15. Availability and changes to Rfun",
      body: [
        "Rfun is provided as it is and as available. We work to keep it running, but it may be interrupted for maintenance, faults or reasons outside our control. We may add, change or remove games, models and features. AI outputs can be inaccurate, unexpected or offensive; review them before relying on them.",
      ],
    },
    {
      title: "16. Our liability",
      body: [
        "We are responsible for loss or damage that you suffer as a foreseeable result of our breach of these terms or of our failure to use reasonable care and skill. We are not responsible for loss or damage that was not foreseeable, that is caused by events outside our reasonable control, or that results from how you use outputs or from your breach of these terms.",
        "Nothing in these terms limits or excludes liability that cannot be limited or excluded by law, including liability for wilful misconduct or gross negligence, and nothing in them affects the rights you have as a consumer under the mandatory law of your country of residence.",
      ],
    },
    {
      title: "17. Changes to these terms",
      body: [
        "We may update these terms when Rfun or the law changes. We publish the new version here with its effective date. If a change materially affects you, we tell Rfun Studio users in advance by e-mail or in Rfun Studio, normally at least 15 days before it applies, except for changes required by law or needed for safety. If you do not agree with a change, you can stop using Rfun and delete your account.",
      ],
    },
    {
      title: "18. Contact and notices",
      body: [
        "You can write to us at stefano@rpagos.com or by post to our registered office (section 1). We contact Rfun Studio users at the e-mail address of their account or with notices in Rfun Studio.",
      ],
    },
    {
      title: "19. Law and disputes",
      body: [
        "These terms are governed by the laws of the Republic of Costa Rica, and the courts of San José, Costa Rica, have jurisdiction over disputes about them. If you are a consumer, you keep the protection of the mandatory rules of the law of your country of residence, and you may bring a claim in the courts that those rules allow.",
        "If you have a problem, please write to us first so that we can try to solve it. You can also contact the consumer protection authority of your country; in Costa Rica, the consumer office of the Ministerio de Economía, Industria y Comercio (MEIC).",
      ],
    },
    {
      title: "20. General",
      body: [
        "If a provision of these terms is found invalid, the rest remains in force. If we do not enforce a provision straight away, we can still enforce it later. These terms are available in English, Spanish and Italian; if a translation differs from the English version, the English version applies, unless the law of your country requires otherwise.",
      ],
    },
  ],
};
