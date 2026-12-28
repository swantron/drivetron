import type { StateRules } from "./types";

/** Sources: 23 V.S.A. §607 (junior operator's license) and the DMV's Driving Practice Log Sheet (VN-210, 07/2019). */
export const vermont: StateRules = {
  code: "VT",
  slug: "vermont",
  name: "Vermont",
  agency: "DMV",
  program: "junior operator licensing",
  permitName: "learner's permit",
  // §607(a)(3)(B): "at least 40 hours of practice behind the wheel, at least 10 of which was nighttime driving"
  totalMinutes: 40 * 60,
  nightMinutes: 10 * 60,
  // §607(a)(3)(A): "possessed a learner's permit for not less than one year"
  holdMonths: 12,
  holdExtraDays: 0,
  permitValidMonths: null,
  // §607(a)(3)(B): a licensed parent or guardian, a driver education instructor, or a licensed person 25 or older, in the front passenger seat
  supervisor:
    "a licensed parent or guardian, a licensed or certified driver education instructor, or another licensed driver 25 or older, in the front passenger seat",
  // VN-210: "Nighttime driving is defined as driving during the period of 30 minutes after sunset, to 30 minutes before sunrise."
  nightDefinition:
    "Vermont's Driving Practice Log Sheet (VN-210) defines nighttime driving as from 30 minutes after sunset to 30 minutes before sunrise. Drivetron uses those times at the drive's location.",
  nightOffsetMinutes: 30,
  practiceNote: "Vermont's 40 hours include 10 at night, over at least a year on the permit.",
  certification: {
    label: "the Driving Practice Log Sheet (VN-210)",
    url: "https://dmv.vermont.gov/sites/dmv/files/documents/VN-210-Driving_Practice_Log_Sheet.pdf",
  },
  formName: "form VN-210",
  // No practiceLog: VN-210 has a line per session with the skills practiced and the provider's initials, laid out differently.
  logAtTest:
    "Vermont's Driving Practice Log Sheet (VN-210) is itself a log: a line per session with the date, time of day, skills practiced, driving environment, duration, and the initials of whoever supervised, then a parent's or guardian's signed certification of at least 40 hours, 10 at night, with their license number. It's submitted to the DMV when the teen applies for the junior license. A printed RoadReady log can take its place.",
  formGuide: {
    form: { label: "Vermont DMV VN-210 (PDF)", url: "https://dmv.vermont.gov/sites/dmv/files/documents/VN-210-Driving_Practice_Log_Sheet.pdf" },
    title: "How to fill in Vermont's VN-210 Driving Practice Log Sheet",
    steps: [
      "Each line of the VN-210 is one session: the date, the time of day, the skills practiced, the driving environment, how long it lasted, and the supervisor's initials. Copy the dates, times, and lengths from Drivetron's printed log.",
      "Add the grand total of practice time on page 4. A parent or guardian answers whether the teen has any driving convictions and certifies at least 40 hours, 10 at night, then signs with their license number.",
      "Night on the VN-210 runs from 30 minutes after sunset to 30 minutes before sunrise, so Drivetron counts a narrower night window for Vermont than sunset to sunrise.",
      "All the hours must be with one of those people riding in the front passenger seat. Drivetron's printed log shows who supervised each drive.",
      "The teen also needs a year on the permit and six months with no permit suspension, revocation, or recall.",
    ],
  },
  notAffiliatedWith: "the State of Vermont or the Vermont Department of Motor Vehicles (DMV)",
  defaultLocation: { lat: 44.2601, lng: -72.5754 },
  stages: [
    {
      title: "Step 1: Learner's permit",
      points: [
        "Drive with a licensed parent or guardian, a driver education instructor, or a licensed driver 25 or older in the front passenger seat.",
        "Hold it at least a year.",
      ],
    },
    {
      title: "Step 2: Junior operator's license",
      points: [
        "At 16 or 17, after a year on the permit, a driver education and training course, the driver examination, the 40-hour certification (10 at night), and a parent's written consent.",
        "No permit suspension, revocation, or recall in the six months before licensure.",
      ],
    },
  ],
  sources: [
    { label: "23 V.S.A. §607: Junior operator's license", url: "https://legislature.vermont.gov/statutes/section/23/009/00607" },
    { label: "Vermont DMV: Driving Practice Log Sheet (VN-210)", url: "https://dmv.vermont.gov/sites/dmv/files/documents/VN-210-Driving_Practice_Log_Sheet.pdf" },
  ],
  verified: "2026-12-20",
};
