const STEPS = [
  {
    n: "01",
    title: "Build your profile once",
    body: "Upload your CV or transcript — confirm each extracted field yourself. Only verified facts feed every check.",
    meta: "cv · transcript · confirm each field",
  },
  {
    n: "02",
    title: "Opportunities arrive, checked",
    body: "Nine boards plus Telegram, RSS and any link you paste — each posting gets a clear verdict with quoted evidence.",
    meta: "9 boards · telegram · any link",
  },
  {
    n: "03",
    title: "Prepare, apply, track — you approve",
    body: "Drafted answers, tracked deadlines, employer replies in one inbox. Nothing sends without you.",
    meta: "you approve every send",
  },
];

export function HowItWorksJourney() {
  return (
    <div className="ohv-how3">
      {STEPS.map((step) => (
        <div key={step.n} className="ohv-h3s">
          <span className="ohv-h3n">{step.n}</span>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
          <span className="ohv-h3m">→ {step.meta}</span>
        </div>
      ))}
    </div>
  );
}
