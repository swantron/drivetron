import type { StateRules } from "./types";

/**
 * Sources: Maine Revised Statutes Title 29-A §1304 (learner's permits) and §1311 (intermediate license), and
 * the BMV Driving Log with its Certification of Driving Time (MVE-21, rev. 5/22).
 */
export const maine: StateRules = {
  code: "ME",
  slug: "maine",
  name: "Maine",
  agency: "BMV",
  program: "graduated licensing",
  permitName: "learner's permit",
  // §1304(1)(H)(2): "a minimum of 70 hours of driving, including 10 hours of night driving"
  totalMinutes: 70 * 60,
  nightMinutes: 10 * 60,
  // §1304(1)(H)(1): "A period of 6 months has passed from the date the person was issued a learner's permit"
  holdMonths: 6,
  holdExtraDays: 0,
  // §1304(1)(D): "The learner's permit is valid for a period of 2 years."
  permitValidMonths: 24,
  // §1304(1)(E): licensed at least 2 years, 20 or older, in the seat beside the driver
  supervisor: "a licensed driver 20 or older who has held a license at least 2 years, in the seat beside the driver",
  // §1304 doesn't say when "night driving" starts.
  nightDefinition: null,
  nightOffsetMinutes: 0,
  practiceNote: "Maine asks for 70 hours, including 10 at night.",
  certification: {
    label: "the Driving Log and Certification of Driving Time (MVE-21)",
    url: "https://www.maine.gov/sos/sites/maine.gov.sos/files/inline-files/MVE-21%20Permittee%20Driving%20Log%20Rev%205-22.pdf",
  },
  formName: "form MVE-21",
  // No practiceLog: MVE-21 asks for each supervising driver's age and license number on every line, which Drivetron doesn't keep.
  logAtTest:
    "Maine's MVE-21 is itself a log: a line per drive with the date and time, the hours and after-dark hours, and the supervising driver's name, age, and license number, then a parent's, stepparent's, guardian's, or spouse's signed certification of the 70 hours, 10 after dark. It's mailed to the BMV to schedule the road test.",
  formGuide: {
    form: { label: "Maine BMV MVE-21 Driving Log (PDF)", url: "https://www.maine.gov/sos/sites/maine.gov.sos/files/inline-files/MVE-21%20Permittee%20Driving%20Log%20Rev%205-22.pdf" },
    title: "How to fill in Maine's MVE-21 driving log",
    steps: [
      "Each line of the MVE-21 is one drive: the date and time, the driving hours and after-dark hours, and the supervising driver's name, age, and license number. Copy the dates, times, and hours from Drivetron's printed log.",
      "Add up the total and night hours at the bottom, then a parent, stepparent, guardian, or spouse signs the certification that the teen drove at least 70 hours, 10 after dark, with a licensed driver 20 or older.",
      "If the person certifying wasn't the main supervising driver, they add the name and address of the licensed driver who accompanied the teen for most of the 70 hours. Drivetron's printed log shows who supervised each drive.",
      "The teen can apply for the road test six months after the permit was issued, by mailing the log to the BMV. Keep a copy.",
    ],
  },
  notAffiliatedWith: "the State of Maine or the Maine Bureau of Motor Vehicles (BMV)",
  defaultLocation: { lat: 44.3106, lng: -69.7795 },
  stages: [
    {
      title: "Step 1: Learner's permit",
      points: [
        "From 15, after driver education and the written exam.",
        "Drive with a licensed driver 20 or older, licensed at least 2 years, beside you.",
        "No handheld phones, even when stopped in traffic.",
        "Valid for 2 years; apply for the license after 6 months.",
      ],
    },
    {
      title: "Step 2: Intermediate license",
      points: [
        "After 6 months on the permit and 70 hours of driving (10 at night).",
        "For 270 days: passengers only from the immediate family unless accompanied by a qualified licensed driver, and no driving from midnight to 5 a.m.",
        "No handheld phones while driving.",
      ],
    },
  ],
  sources: [
    { label: "Maine 29-A §1304: Learner's permits", url: "https://legislature.maine.gov/statutes/29-A/title29-Asec1304.html" },
    { label: "Maine 29-A §1311: Intermediate license", url: "https://legislature.maine.gov/statutes/29-A/title29-Asec1311.html" },
    { label: "Maine BMV: Driving Log (MVE-21)", url: "https://www.maine.gov/sos/sites/maine.gov.sos/files/inline-files/MVE-21%20Permittee%20Driving%20Log%20Rev%205-22.pdf" },
  ],
  verified: "2026-12-20",
};
