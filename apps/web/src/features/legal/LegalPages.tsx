// Plain-language terms and privacy notice for the demo platform. Content, not UI chrome, so it
// lives here rather than in the i18n catalogue. It must stay truthful to what the code does
// (docs/SECURITY.md, docs/DATABASE_DESIGN.md §retention); no invented legal entity details.
import { FileText, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { TERMS_VERSION } from "@mojgrad/shared";

function LegalLayout({ icon, title, intro, children }: { icon: ReactNode; title: string; intro: string; children: ReactNode }) {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 pt-6 pb-12 sm:px-6 lg:pt-2">
      <title>{`${title} · MojGrad.ba`}</title>
      <div className="surface-card p-6 sm:p-10">
        <span className="flex size-14 items-center justify-center rounded-3xl bg-[image:var(--gradient-brand)] text-white shadow-glow">{icon}</span>
        <h1 className="mt-5 text-h1 text-ink-900">{title}</h1>
        <p className="mt-3 text-body-lg text-ink-700">{intro}</p>
        <p className="mt-2 text-caption font-semibold text-ink-600">Verzija {TERMS_VERSION}</p>
        <div className="mt-8 space-y-7 text-body text-ink-800 [&_h2]:text-h3 [&_h2]:text-ink-900 [&_li]:ml-5 [&_li]:list-disc [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:space-y-1.5">
          {children}
        </div>
      </div>
    </article>
  );
}

export function TermsComponent() {
  return (
    <LegalLayout
      icon={<FileText className="size-7" aria-hidden="true" />}
      title="Uslovi korištenja"
      intro="MojGrad.ba pomaže građanima da prijave komunalne probleme i prate njihovo rješavanje. Ovo je demonstracijska verzija: institucije i njihove aktivnosti su simulirane."
    >
      <section>
        <h2>Šta platforma jeste, a šta nije</h2>
        <p>Platforma ne zamjenjuje hitne službe. Za opasnost po život ili imovinu odmah nazovi 122 (policija), 123 (vatrogasci) ili 124 (hitna pomoć).</p>
        <p>U demo verziji prijave ne stižu stvarnim gradskim službama. Institucije označene oznakom „Simulacija“ ne predstavljaju stvarne organe.</p>
      </section>
      <section>
        <h2>Tvoje obaveze</h2>
        <ul>
          <li>Prijavljuj stvarne probleme na javnim površinama, tačno i bez pretjerivanja.</li>
          <li>Ne objavljuj lica, registarske tablice, lične podatke drugih ljudi ni uvredljiv sadržaj.</li>
          <li>Poštuj druge u komentarima. Govor mržnje, prijetnje i spam se uklanjaju.</li>
        </ul>
      </section>
      <section>
        <h2>Moderacija</h2>
        <p>Moderatori mogu sakriti sadržaj koji krši ova pravila i privremeno ograničiti račun. Svaka takva radnja se bilježi s razlogom.</p>
      </section>
      <section>
        <h2>Javni sadržaj</h2>
        <p>Prijave, fotografije i komentari su javni. Prijavu možeš objaviti bez prikaza imena; tada je javno ne povezujemo s tvojim profilom.</p>
      </section>
    </LegalLayout>
  );
}

export function PrivacyComponent() {
  return (
    <LegalLayout
      icon={<ShieldCheck className="size-7" aria-hidden="true" />}
      title="Politika privatnosti"
      intro="Prikupljamo samo ono što je potrebno da platforma radi i da bude sigurna."
    >
      <section>
        <h2>Koje podatke čuvamo</h2>
        <ul>
          <li>Račun: e-mail adresu, ime za prikaz, glavni grad i lozinku (samo kao siguran heš, Argon2id).</li>
          <li>Prijave: opis, kategoriju, lokaciju i fotografije koje pošalješ. Fotografijama brišemo skrivene metapodatke, uključujući GPS iz kamere.</li>
          <li>Sigurnost: IP adresu i opis uređaja uz prijave na račun, da možeš vidjeti i odjaviti svoje uređaje i da spriječimo zloupotrebu.</li>
        </ul>
      </section>
      <section>
        <h2>Kolačići</h2>
        <p>Koristimo samo jedan neophodan kolačić za prijavu na račun (HttpOnly, nije dostupan skriptama). Nema kolačića za oglašavanje ni praćenje.</p>
      </section>
      <section>
        <h2>Ko vidi tvoje podatke</h2>
        <p>E-mail adresu ne prikazujemo javno. Javno su vidljivi ime za prikaz (ako je profil javan), prijave i komentari. Službe vide prijave dodijeljene njima.</p>
        <p>Ako si terenski radnik neke službe, njeni službenici vide tvoje ime za prikaz i tvoje zadatke. Fotografije završenog posla postaju javne uz rješenje prijave tek kad ih službenik odobri, i to bez tvog imena.</p>
      </section>
      <section>
        <h2>Obavještenja na telefonu</h2>
        <p>
          Ako ih uključiš, čuvamo adresu koju je tvoj preglednik dobio od svog servisa za obavještenja (Google za Chrome, Mozilla za Firefox, Apple za Safari,
          Microsoft za Edge na Windowsu), ključeve za šifrovanje i kratak opis uređaja. Sadržaj obavještenja šifrujemo tako da ga taj servis ne može pročitati:
          vidi samo da mu MojGrad.ba šalje poruku, kada i koliko je velika.
        </p>
        <p>Obavještenja isključuješ u postavkama. Odjava s uređaja briše njegove podatke za obavještenja, a brisanje računa sve.</p>
      </section>
      <section>
        <h2>Tvoja prava</h2>
        <p>U postavkama možeš promijeniti podatke, odjaviti uređaje, sakriti profil ili obrisati račun. Brisanjem računa uklanjamo tvoje lične podatke; prijave ostaju javne bez tvog imena kako bi rješavanje moglo biti završeno.</p>
      </section>
      <section>
        <h2>Kontakt</h2>
        <p>Kontakt za pitanja o privatnosti bit će objavljen prije javnog pokretanja platforme.</p>
      </section>
    </LegalLayout>
  );
}
