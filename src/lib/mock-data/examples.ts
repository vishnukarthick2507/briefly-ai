import type { CreateProjectInput } from "@/types";

export interface ExampleIdea extends CreateProjectInput {
  id: string;
  label: string;
  summary: string;
}

export const EXAMPLE_IDEAS: ExampleIdea[] = [
  {
    id: "bakery",
    label: "Bakery ordering",
    summary: "A neighbourhood bakery that wants cake orders online.",
    title: "Hearth & Crumb — Online Bakery",
    description:
      "A direct-to-customer website for a neighbourhood bakery, with cake browsing and online ordering.",
    industry: "Hospitality & Food",
    initialIdea:
      "I want a website for my bakery where customers can order cakes online. We bake everything fresh daily and want to make ordering birthday cakes easier for our regulars. I think customers should be able to pay online and either pick up their order or get it delivered. Maybe there should be a way to see what is available today and book a collection slot.",
  },
  {
    id: "fieldnote",
    label: "Field inspections",
    summary: "A mobile inspection app that works without signal.",
    title: "Fieldnote — Site Inspection App",
    description:
      "A mobile-first inspection tool for construction supervisors who document site visits and share issues with project managers.",
    industry: "Construction & Field Services",
    initialIdea:
      "Our supervisors visit three to five construction sites a day and write notes on paper. I want a mobile app where they can capture photos and checklist results, add a voice note, and send a daily report to the project manager. It should work when there is no signal in basements or lift shafts. Managers need a simple dashboard to see open issues. We may connect it to Procore later, but I am not sure whether that is needed for launch.",
  },
  {
    id: "clinic",
    label: "Patient intake",
    summary: "A calm, accessible pre-visit intake portal for a clinic.",
    title: "Northstar Clinic — Patient Intake Portal",
    description:
      "A calm, accessible pre-visit intake flow for a multi-specialty clinic, replacing printable PDF forms.",
    industry: "Healthcare & Wellness",
    initialIdea:
      "We are a multi-specialty clinic and our patients fill in paper forms in the waiting room. I want a secure patient intake portal where patients can complete their details before the visit, upload insurance documents, and choose a preferred appointment time. Receptionists should see completed forms before the patient arrives. We must follow our data retention policy, which our compliance officer will share. The portal must be easy to use for older patients, and it should be accessible from a phone or a computer.",
  },
];
