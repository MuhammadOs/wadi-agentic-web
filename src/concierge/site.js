// Mounts the assistant in the concierge page. Loaded with <script type="module" src="site.js">.
// The concierge has no irreversible action of its own: bookings open in the partner
// sites' own windows, where the visitor confirms them.
import { AssistantMount } from "./shared/assistant-mount.js";

AssistantMount.GREETING = {
  en: "Hello! I'm the Wadi Al-Noor Concierge. Tell me what brings you to town, and I'll ask Yasmina Garden Suites and Lulu Dental Clinic (after you allow each one) for free apartments, prices and open appointment times, then put a day-by-day plan on this page.",
  ar: "أهلاً! أنا كونسيرج وادي النور. أخبرني بسبب زيارتك، وسأسأل أجنحة حديقة ياسمينة وعيادة لؤلؤة لطب الأسنان (بعد موافقتك على كل منهما) عن الشقق المتاحة والأسعار ومواعيد الكشف، ثم أضع خطة يوماً بيوم على هذه الصفحة.",
};

AssistantMount.DIALOGS = {};

if (typeof window !== "undefined") {
  await AssistantMount.start(new URL("./", import.meta.url).href);
}

export { AssistantMount };
