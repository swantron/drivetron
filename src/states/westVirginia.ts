import type { StateRules } from "./types";

/**
 * Sources: West Virginia DMV "Graduated Driver's Licensing (GDL)" and the 50-Hour Certification Log for
 * Driver's License Applicants Under Age 18 (DMV-10-GDL, rev. 09/14).
 */
export const westVirginia: StateRules = {
  code: "WV",
  slug: "west-virginia",
  name: "West Virginia",
  agency: "DMV",
  program: "Graduated Driver's Licensing (GDL)",
  permitName: "Level 1 instruction permit",
  // DMV: "50 hour certification form completed, with 10 of the hours being at night"
  totalMinutes: 50 * 60,
  nightMinutes: 10 * 60,
  // DMV: "Held a Level I permit for six (6) months"
  holdMonths: 6,
  holdExtraDays: 0,
  // DMV: Level 1 expires on the 18th birthday (with a 30-day grace period), not a term from its issue date
  permitValidMonths: null,
  // DMV Level 1: "Must have a licensed driver 21 or over in front seat"
  supervisor: "a licensed driver 21 or older, in the front seat",
  // DMV doesn't say when "night" starts.
  nightDefinition: null,
  nightOffsetMinutes: 0,
  practiceNote: "West Virginia's 50 hours include 10 at night, and Level 1 driving is only from 5 a.m. to 10 p.m.",
  certification: {
    label: "the 50-Hour Certification Log (DMV-10-GDL)",
    url: "https://webapps.transportation.wv.gov/TWS/WVDOTDocumentStorageMigration/PDF/Transportation/DMV/DMVFormSearch/DMV-GDL-10.pdf",
  },
  formName: "form DMV-10-GDL",
  // No practiceLog: DMV-10-GDL has a line per session with its location, which Drivetron doesn't keep.
  logAtTest:
    "West Virginia's DMV-10-GDL is itself a log: a line per practice session with the date, location, time period, weather, daytime and nighttime hours, and the supervising adult's initials, then a parent's or guardian's signed certification with their driver's license number. It must be presented when the teen applies for the Level 2 license; a Driver Education Card can take its place.",
  formGuide: {
    form: { label: "WV DMV DMV-10-GDL (PDF)", url: "https://webapps.transportation.wv.gov/TWS/WVDOTDocumentStorageMigration/PDF/Transportation/DMV/DMVFormSearch/DMV-GDL-10.pdf" },
    title: "How to fill in West Virginia's DMV-10-GDL",
    steps: [
      "Each line is one practice session: the date, where (city, interstate, country road), the time period, the weather, the hours by day and by night, and the supervising adult's initials. Copy them from Drivetron's printed log, which has the date, times, weather and supervisor for every drive.",
      "Enter the total practice hours: at least 50, 10 of them at night, with a licensed driver 21 or older.",
      "A parent or guardian signs the certification under penalty of perjury, with their driver's license number and the teen's permit number. A Driver Education Card can certify the hours instead.",
      "The teen also needs six months on the Level 1 permit, infraction-free, and the road skills test.",
    ],
  },
  notAffiliatedWith: "the State of West Virginia or the West Virginia Division of Motor Vehicles (DMV)",
  defaultLocation: { lat: 38.3498, lng: -81.6326 },
  stages: [
    {
      title: "Level 1: Instruction permit",
      points: [
        "From 15, after the knowledge test, with a parent's or guardian's signature.",
        "A licensed driver 21 or older in the front seat; driving only from 5 a.m. to 10 p.m.",
        "No more than two non-family passengers besides the supervising adult; no phone use.",
        "Hold it six months, infraction-free.",
      ],
    },
    {
      title: "Level 2: Intermediate license",
      points: [
        "From 16, after six infraction-free months at Level 1, the 50-hour certification (10 at night), and the road skills test.",
        "First six months: no non-family passengers under 20; second six months: no more than one.",
        "Unsupervised from 5 a.m. to 10 p.m.; from 10 p.m. to 5 a.m. only with a supervising adult, or for work, school or religious activities, or emergencies.",
      ],
    },
  ],
  sources: [
    { label: "West Virginia DMV: Graduated Driver's Licensing (GDL)", url: "https://dmv.wv.gov/graduated-drivers-licensing-gdl" },
    { label: "WV DMV: 50-Hour Certification Log (DMV-10-GDL)", url: "https://webapps.transportation.wv.gov/TWS/WVDOTDocumentStorageMigration/PDF/Transportation/DMV/DMVFormSearch/DMV-GDL-10.pdf" },
  ],
  verified: "2026-12-20",
};
