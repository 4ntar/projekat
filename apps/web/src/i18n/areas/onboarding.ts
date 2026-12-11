// Bosnian strings for the onboarding walkthrough (`/` for guests, `/o-platformi`).
// They load with the code that imports this module, not with the app's entry (docs/PERFORMANCE.md §1).
// Every file that uses "onboarding.*" keys imports this module (src/i18n/areas.test.ts).
import { addStrings } from "@/i18n/strings";

export const onboarding = {
  eyebrow: "Kako funkcioniše",
  headline: "Bolji grad počinje",
  headlineAccent: "od tebe.",
  lead: "Primijetiš problem u ulici? Za par dodira stiže do službe koja ga rješava, a ti pratiš svaki korak.",
  stepOf: "Korak {{current}} od {{total}}",
  steps: {
    photo: { title: "Uslikaj problem", text: "Udarna rupa, pregorjela svjetiljka ili divlja deponija: fotografija kaže više od opisa." },
    pin: { title: "Označi tačnu lokaciju", text: "Pin na mapi pokazuje službi tačno gdje treba doći. Bez traženja i nagađanja." },
    send: { title: "Pošalji i prati status", text: "Prijava ide nadležnoj službi. Svaku promjenu vidiš odmah, bez zvanja i čekanja u redu." },
    together: { title: "Zajedno do rješenja", text: "Komšije podrže prijavu, grad vidi šta je najvažnije, a ti dobiješ obavijest kad je riješeno." },
  },
  start: "Započni",
  signIn: "Prijavi se",
  noAccount: "Nemaš račun?",
  register: "Registruj se",
  skip: "Preskoči",
  pause: "Pauziraj prikaz",
  play: "Nastavi prikaz",
  goToStep: "Prikaži korak {{n}}",
  carousel: "Kako koristiti MojGrad.ba",
} as const;

addStrings({ onboarding });
