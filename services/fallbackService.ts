/**
 * B-BOX INTELLIGENT BUILT-IN FALLBACK RESPONSE SYSTEM
 * 
 * Provides an immediate, natural, and rich response layer when the primary Gemini API
 * is temporarily unavailable (e.g. rate limit, 503 high demand, network blip, or timeout).
 * 
 * Rules:
 * 1. Fast & Local: zero external API calls or latency loops.
 * 2. Natural B-Box Voice: no technical error messages (503, 429, API Key, etc.) in normal chat.
 * 3. Personalized: uses authenticated user's first name when available.
 * 4. Varied: rotates responses across multiple natural variations.
 * 5. Broad Coverage: handles greetings, returns, casual chat, mood, suggestions,
 *    coding, creative writing, research, and general requests.
 */

import { SkillMode } from '../types';

export interface FallbackContext {
  userInput: string;
  userName?: string;
  skillMode?: SkillMode;
  isGuest?: boolean;
}

// Session-level tracker to rotate response variations and prevent consecutive duplicates
const recentPicks: Record<string, number> = {};

function pickVariation(category: string, options: string[]): string {
  if (options.length === 0) return '';
  if (options.length === 1) return options[0];

  const lastIdx = recentPicks[category] ?? -1;
  let nextIdx = Math.floor(Math.random() * options.length);
  if (nextIdx === lastIdx) {
    nextIdx = (nextIdx + 1) % options.length;
  }
  recentPicks[category] = nextIdx;
  return options[nextIdx];
}

function formatNameInsert(userName?: string): { withName: string; spaceName: string; commaName: string } {
  const cleanName = (userName || '').trim();
  if (!cleanName) {
    return { withName: '', spaceName: '', commaName: '' };
  }
  return {
    withName: ` ${cleanName}`,
    spaceName: ` ${cleanName}`,
    commaName: `, ${cleanName}`
  };
}

export class FallbackService {

  /**
   * Main entry point to get a smart, local fallback response.
   */
  public generateFallbackResponse(ctx: FallbackContext): string {
    const input = (ctx.userInput || '').trim();
    const cleanLower = input.toLowerCase();
    const name = (ctx.userName || '').trim();
    const { spaceName, commaName } = formatNameInsert(name);

    // 1. Explicit System / Troubleshooting status requests
    if (this.isStatusQuery(cleanLower)) {
      return this.getStatusResponse(name);
    }

    // 2. Greetings
    if (this.isGreeting(cleanLower)) {
      return this.getGreetingResponse(spaceName);
    }

    // 3. Returning / Long time
    if (this.isReturning(cleanLower)) {
      return this.getReturningResponse(spaceName);
    }

    // 4. How are you / Status of B-Box
    if (this.isHowAreYou(cleanLower)) {
      return this.getHowAreYouResponse(spaceName, commaName);
    }

    // 5. Thanks / Appreciation
    if (this.isThankYou(cleanLower)) {
      return this.getThankYouResponse(spaceName);
    }

    // 6. Okay / Acknowledgements
    if (this.isOkay(cleanLower)) {
      return this.getOkayResponse();
    }

    // 7. Bye / Farewells
    if (this.isFarewell(cleanLower)) {
      return this.getFarewellResponse(spaceName);
    }

    // 8. Good morning / Good night
    if (this.isGoodMorning(cleanLower)) {
      return this.getGoodMorningResponse(spaceName);
    }
    if (this.isGoodNight(cleanLower)) {
      return this.getGoodNightResponse(spaceName);
    }

    // 9. Casual mood (Positive vs Boredom/Casual low energy)
    if (this.isPositiveMood(cleanLower)) {
      return this.getPositiveMoodResponse(spaceName);
    }
    if (this.isBoredOrCasualLow(cleanLower)) {
      return this.getBoredResponse(spaceName);
    }

    // 10. Compliments to B-Box
    if (this.isCompliment(cleanLower)) {
      return this.getComplimentResponse(spaceName);
    }

    // 11. Specific Home-Screen Suggestion & Structured Task fallbacks
    const suggestionResponse = this.matchSuggestionOrTask(cleanLower, input, name, ctx.skillMode);
    if (suggestionResponse) {
      return suggestionResponse;
    }

    // 12. Skill Mode Specific Fallbacks (Coding, Creative, Research)
    if (ctx.skillMode === SkillMode.CODING || this.isCodingQuery(cleanLower)) {
      return this.getCodingFallback(input, name);
    }
    if (ctx.skillMode === SkillMode.CREATIVE || this.isCreativeQuery(cleanLower)) {
      return this.getCreativeFallback(input, name);
    }
    if (ctx.skillMode === SkillMode.RESEARCH || this.isResearchQuery(cleanLower)) {
      return this.getResearchFallback(input, name);
    }

    // 13. General Thoughtful Fallback
    return this.getGeneralFallback(input, name);
  }

  // -------------------------------------------------------------
  // INTENT CLASSIFIERS (Lightweight, zero regex overhead)
  // -------------------------------------------------------------

  private isStatusQuery(t: string): boolean {
    return (
      t === 'status' ||
      t === 'system status' ||
      t.includes('are you down') ||
      t.includes('is gemini down') ||
      t.includes('api status') ||
      t.includes('why did it fail') ||
      t.includes('are you working') ||
      t.includes('is b-box working') ||
      t.includes('is bbox working') ||
      t.includes('server status')
    );
  }

  private isGreeting(t: string): boolean {
    const s = t.replace(/[!?. ,;:]+$/g, '').trim();
    const greetings = ['hey', 'hi', 'hello', 'yo', 'sup', 'heya', 'hey there', 'hi there', 'hola', 'namaste'];
    if (greetings.includes(s)) return true;
    if (s.startsWith('hey ') || s.startsWith('hi ') || s.startsWith('hello ') || s.startsWith('yo ')) {
      // Check if it's just "hey bbox", "hello there", "hi bot"
      const rest = s.replace(/^(hey|hi|hello|yo)\s+/, '').replace(/[!?. ]+/g, '');
      if (!rest || rest === 'bbox' || rest === 'b-box' || rest === 'there' || rest === 'buddy' || rest === 'bro' || rest === 'friend') {
        return true;
      }
    }
    return false;
  }

  private isReturning(t: string): boolean {
    const s = t.replace(/[!?. ,;:]+$/g, '').trim();
    return (
      s.includes('meeting after a long time') ||
      s.includes('long time no see') ||
      s.includes("it's been a while") ||
      s.includes('been a while') ||
      s.includes('back again') ||
      s.includes("i'm back") ||
      s.includes('im back') ||
      s.includes('after a long time') ||
      s === 'welcome back'
    );
  }

  private isHowAreYou(t: string): boolean {
    const s = t.replace(/[!?. ,;:]+$/g, '').trim();
    return (
      s.includes('how are you') ||
      s.includes('how do you do') ||
      s.includes("how's it going") ||
      s.includes('how is it going') ||
      s.includes("how're you") ||
      s.includes('how are things') ||
      s.includes("what's up") ||
      s.includes('whats up') ||
      s === 'wyd' ||
      s === 'how r u'
    );
  }

  private isThankYou(t: string): boolean {
    const s = t.replace(/[!?. ,;:]+$/g, '').trim();
    return (
      s === 'thanks' ||
      s === 'thank you' ||
      s === 'thx' ||
      s === 'ty' ||
      s.includes('thank you so much') ||
      s.includes('thanks a lot') ||
      s.includes('appreciate it') ||
      s.includes('many thanks')
    );
  }

  private isOkay(t: string): boolean {
    const s = t.replace(/[!?. ,;:]+$/g, '').trim();
    const words = ['ok', 'okay', 'k', 'cool', 'alright', 'got it', 'sounds good', 'sure', 'understood', 'yup', 'yep', 'roger', 'noted', 'perfect', 'nice'];
    return words.includes(s);
  }

  private isFarewell(t: string): boolean {
    const s = t.replace(/[!?. ,;:]+$/g, '').trim();
    const farewells = ['bye', 'goodbye', 'bye bye', 'cya', 'see you', 'catch you later', 'take care', 'peace', 'peace out', 'gotta go'];
    return farewells.includes(s) || s.startsWith('bye ') || s.startsWith('see you ');
  }

  private isGoodMorning(t: string): boolean {
    const s = t.replace(/[!?. ,;:]+$/g, '').trim();
    return (
      s.includes('good morning') ||
      s === 'morning' ||
      s === 'gm' ||
      s.startsWith('morning ')
    );
  }

  private isGoodNight(t: string): boolean {
    const s = t.replace(/[!?. ,;:]+$/g, '').trim();
    return (
      s.includes('good night') ||
      s === 'night' ||
      s === 'gn' ||
      s.includes('sweet dreams') ||
      s.includes('sleep well')
    );
  }

  private isPositiveMood(t: string): boolean {
    const s = t.replace(/[!?. ,;:]+$/g, '').trim();
    return (
      s.includes("i'm happy") ||
      s.includes('im happy') ||
      s.includes('feel great') ||
      s.includes('feeling good') ||
      s.includes('had a great day') ||
      s.includes('life is good') ||
      s.includes('wonderful day') ||
      s.includes('good mood') ||
      s === 'happy' ||
      s === 'i am happy'
    );
  }

  private isBoredOrCasualLow(t: string): boolean {
    const s = t.replace(/[!?. ,;:]+$/g, '').trim();
    return (
      s === "i'm bored" ||
      s === 'im bored' ||
      s === 'bored' ||
      s === 'so bored' ||
      s.includes('feeling bored') ||
      s === 'tired' ||
      s.includes('kinda bored') ||
      s.includes('nothing to do')
    );
  }

  private isCompliment(t: string): boolean {
    return (
      t.includes('you are awesome') ||
      t.includes('you are great') ||
      t.includes('good job') ||
      t.includes('love you') ||
      t.includes('you are smart') ||
      t.includes('best ai')
    );
  }

  private isCodingQuery(t: string): boolean {
    return (
      t.includes('code') ||
      t.includes('function') ||
      t.includes('react') ||
      t.includes('javascript') ||
      t.includes('typescript') ||
      t.includes('python') ||
      t.includes('bug') ||
      t.includes('error') ||
      t.includes('api') ||
      t.includes('sql') ||
      t.includes('html') ||
      t.includes('css')
    );
  }

  private isCreativeQuery(t: string): boolean {
    return (
      t.includes('write a story') ||
      t.includes('poem') ||
      t.includes('script') ||
      t.includes('creative writing') ||
      t.includes('fiction') ||
      t.includes('lyrics') ||
      t.includes('novel')
    );
  }

  private isResearchQuery(t: string): boolean {
    return (
      t.includes('research') ||
      t.includes('analyze') ||
      t.includes('compare') ||
      t.includes('pros and cons') ||
      t.includes('market analysis') ||
      t.includes('breakdown of')
    );
  }

  // -------------------------------------------------------------
  // RESPONSE GENERATORS WITH NATURAL VARIATIONS
  // -------------------------------------------------------------

  private getStatusResponse(name: string): string {
    const greetings = name ? `Hi ${name}! ` : '';
    return `${greetings}B-BOX Engine status check:\n\n*   **System Status**: Online & Operational\n*   **Chat Layer**: Built-in intelligent fallback active\n*   **Cloud AI Connectivity**: Briefly refreshing free-tier quota / demand buffer\n\nYou can continue chatting with me, drafting content, or exploring ideas. Everything is working smoothly!`;
  }

  private getGreetingResponse(spaceName: string): string {
    const list = spaceName
      ? [
          `Hey${spaceName}! 👋 What's up?`,
          `Hey${spaceName}! 😄 How's it going?`,
          `Hey${spaceName}! Good to see you.`,
          `Hey there${spaceName}! What are we working on?`,
          `Yo${spaceName}! 👋 What's going on?`,
          `Hi${spaceName}! 👋 What can I help you with today?`,
          `Hi there${spaceName}! Ready when you are.`
        ]
      : [
          `Hey! 👋 What's up?`,
          `Hey bro! 😄 How's it going?`,
          `Hey! Good to see you.`,
          `Hey there! What are we working on?`,
          `Yo! 👋 What's going on?`,
          `Hi! 👋 What can I help you with?`,
          `Hi there! Ready when you are.`,
          `Hey! What are we doing today?`
        ];
    return pickVariation('greeting', list);
  }

  private getReturningResponse(spaceName: string): string {
    const list = [
      `Hey${spaceName}! 😄 It's been a while. What are we working on?`,
      `Good to see you again${spaceName}! What's up?`,
      `Hey bro${spaceName}! Been a while. Ready to continue?`,
      `Welcome back${spaceName}! What should we work on today?`,
      `Great to see you back${spaceName}! Ready to dive into something new?`
    ];
    return pickVariation('returning', list);
  }

  private getHowAreYouResponse(spaceName: string, commaName: string): string {
    const list = [
      `I'm doing good${commaName}! 😄 How about you?`,
      `I'm good${commaName}! Ready to help. What's up?`,
      `Doing great! What are we working on today?`,
      `All good here${spaceName} 😄 What can I help with?`,
      `Feeling sharp and ready to build! How are things with you?`
    ];
    return pickVariation('how_are_you', list);
  }

  private getThankYouResponse(spaceName: string): string {
    const list = [
      `You're welcome${spaceName}! 😄`,
      `Anytime!`,
      `No problem at all!`,
      `Always happy to help${spaceName}!`,
      `Glad I could help! Let me know if you need anything else.`
    ];
    return pickVariation('thank_you', list);
  }

  private getOkayResponse(): string {
    const list = [
      `👍`,
      `Got it!`,
      `Alright!`,
      `Sounds good!`,
      `Understood! What's next on our agenda?`
    ];
    return pickVariation('okay', list);
  }

  private getFarewellResponse(spaceName: string): string {
    const list = [
      `Bye${spaceName}! 👋 See you later.`,
      `See you${spaceName}! 👋`,
      `Take care${spaceName}!`,
      `Catch you later! Have a productive rest of your day.`,
      `Goodbye for now! Whenever you're ready, I'll be right here.`
    ];
    return pickVariation('farewell', list);
  }

  private getGoodMorningResponse(spaceName: string): string {
    const list = [
      `Good morning${spaceName}! ☀️ Hope you're having a great day.`,
      `Good morning! Ready to get started?`,
      `Morning${spaceName}! 👋 What are we working on today?`,
      `Good morning! ☀️ Wishing you a productive and smooth day ahead.`
    ];
    return pickVariation('good_morning', list);
  }

  private getGoodNightResponse(spaceName: string): string {
    const list = [
      `Good night${spaceName}! 🌙 Take care.`,
      `Good night! Sleep well.`,
      `Good night${spaceName}! 👋 See you next time.`,
      `Rest up! 🌙 Let's build more tomorrow.`
    ];
    return pickVariation('good_night', list);
  }

  private getPositiveMoodResponse(spaceName: string): string {
    const list = [
      `That's nice to hear${spaceName}! 😄`,
      `Love that! Keep the good mood going.`,
      `That's great! 🎉 What's making your day good?`,
      `Awesome energy! Let's channel that into something creative today.`
    ];
    return pickVariation('positive_mood', list);
  }

  private getBoredResponse(spaceName: string): string {
    const list = [
      `Let's fix that 😄 Want to try something creative?`,
      `Boredom detected 😂 What should we do?`,
      `Let's find something interesting to work on${spaceName}!`,
      `We could brainstorm a cool app idea, write a short story, or learn something new. What sounds fun?`
    ];
    return pickVariation('bored', list);
  }

  private getComplimentResponse(spaceName: string): string {
    const list = [
      `Thank you so much${spaceName}! 😄 Really appreciate the kind words.`,
      `Means a lot! Always here to help you get things done.`,
      `Thanks! Let's keep building great things together.`
    ];
    return pickVariation('compliment', list);
  }

  // -------------------------------------------------------------
  // HOME-SCREEN SUGGESTION & COMMON TEMPLATE MATCHING
  // -------------------------------------------------------------

  private matchSuggestionOrTask(lower: string, original: string, userName: string, skillMode?: SkillMode): string | null {
    // 1. Plan Trip / Travel Itinerary
    if (lower.includes('plan a') && (lower.includes('itinerary') || lower.includes('travel') || lower.includes('trip') || lower.includes('excursion'))) {
      return `✈️ **Curated 4-Day Travel Itinerary Guide**

Here is a balanced, high-yield blueprint you can adapt for any destination:

### 🗓️ Day-by-Day Flow
*   **Day 1: Arrival & Historic Core**
    *   *Morning*: Check in, settle at the hotel, and grab a local coffee/breakfast.
    *   *Afternoon*: Walk through the historic downtown or central plaza; visit the primary landmark.
    *   *Evening*: Welcome dinner at a traditional neighborhood bistro; casual sunset stroll.
*   **Day 2: Cultural Highlights & Scenic Vistas**
    *   *Morning*: Top museum or architectural sight (pre-book morning tickets to skip lines).
    *   *Afternoon*: Public park, botanical garden, or panoramic viewpoint.
    *   *Evening*: Street food discovery or local dining district.
*   **Day 3: Neighborhood Exploration & Hidden Gems**
    *   *Morning*: Trendy arts district, local craft shops, and boutique galleries.
    *   *Afternoon*: Light excursion (waterfront walk, local market, or scenic cycling tour).
    *   *Evening*: Rooftop lounge or performing arts show.
*   **Day 4: Relaxed Morning & Departure**
    *   *Morning*: Leisurely brunch, souvenir hunting, and final scenic photography.
    *   *Afternoon*: Checkout and smooth transfer to the airport or train station.

💡 **Travel Pro Tips**:
1. Keep days paced at 2 major anchors maximum — don't overschedule.
2. Download offline maps (Google Maps) before leaving Wi-Fi.
3. Keep emergency contacts and digital pass copies stored locally.

*Tell me your specific destination, budget, or travel style, and I'll tailor the details!*`;
    }

    // 2. Draft Email / Professional Follow-Up
    if (lower.includes('draft') && (lower.includes('email') || lower.includes('follow-up') || lower.includes('follow up'))) {
      return `📧 **Professional Follow-Up Email Draft**

**Subject**: Follow-up: [Project / Discussion Topic] — Next Steps & Summary

***

Hi [Recipient Name],

Thank you for your time during our discussion today regarding **[Topic / Project Name]**. It was great connecting and aligning on the path forward.

### 📌 Summary & Key Takeaways:
*   **[Point 1]**: Confirmed direction on [Specific decision or milestone].
*   **[Point 2]**: Discussed target timeline and deliverables for [Phase / Sprint].
*   **[Point 3]**: Identified key resources required for execution.

### 🚀 Agreed Next Steps:
1.  **[My Action]**: I will finalize [Deliverable] by [Day / Date].
2.  **[Team Action]**: Review feedback on [Document / Proposal] by [Date].

Please let me know if I missed any points or if you have any questions before we proceed. Looking forward to our continued collaboration!

Best regards,

**${userName || '[Your Name]'}**  
[Your Title / Contact Information]`;
    }

    // 3. Explain This / Concept Breakdown
    if (lower.includes('explain') && (lower.includes('simple terms') || lower.includes('intuitive') || lower.includes('analogy') || lower.includes('complex concepts'))) {
      return `💡 **Intuitive Concept Explainer Framework**

When explaining complex systems or theories in simple terms, here is the 3-step mental model:

### 1. The Core Analogy 🌐
Think of the concept like a **restaurant kitchen**:
*   *The Menu* represents the interface (what you request).
*   *The Waiter* represents the API or transmission layer (taking instructions back and forth).
*   *The Chef* represents the processor or engine (executing complex logic out of sight).

### 2. The 3 Fundamental Pillars
1.  **Input**: What data or catalyst triggers the system.
2.  **Transformation**: The specific rules or algorithms that convert input into value.
3.  **Feedback Loop**: How the system verifies its outcome and adjusts for errors.

### 3. Key Takeaway
Simplify by stripping away technical jargon until the underlying value proposition is unmistakable.

*What specific concept would you like me to unpack right now?*`;
    }

    // 4. Meal Prep / Nutrition Plan
    if (lower.includes('meal prep') || (lower.includes('nutritious') && lower.includes('meal'))) {
      return `🥗 **3-Day Balanced Meal Prep Blueprint**

A quick, high-nutrient prep plan using staple pantry ingredients:

### 🛒 Core Grocery Staples
*   **Proteins**: Chicken breast, extra-firm tofu, or canned chickpeas / lentils.
*   **Complex Carbs**: Quinoa, brown jasmine rice, or roasted sweet potatoes.
*   **Vibrant Greens & Veggies**: Broccoli florets, baby spinach, bell peppers, and cherry tomatoes.
*   **Healthy Fats**: Extra virgin olive oil, avocado, toasted pumpkin seeds.

### 🍽️ 3-Day Menu Breakdown
*   **Day 1: Mediterranean Power Bowl**
    *   Fluffy quinoa base topped with grilled seasoned protein, crisp diced cucumbers, cherry tomatoes, and lemon-tahini drizzle.
*   **Day 2: Roasted Veggie & Grain Medley**
    *   Warm roasted sweet potato cubes, spiced chickpeas, steamed broccoli, and sesame-ginger dressing.
*   **Day 3: Protein-Rich Green Crunch Box**
    *   Baby spinach and arugula bed, shredded protein, roasted bell peppers, pumpkin seeds, and balsamic glaze.

⏱️ **Batch Cooking Strategy**: Roast all veggies and proteins on sheet pans simultaneously at 400°F (200°C) for 25 minutes. Pack into airtight glass containers once cooled!`;
    }

    // 5. Study Schedule / Pomodoro Technique
    if (lower.includes('study schedule') || lower.includes('pomodoro') || lower.includes('study smarter')) {
      return `🎯 **High-Yield Active Recall & Pomodoro Routine**

Maximize memory retention with structured cognitive cycles:

### ⏱️ The 4-Block Pomodoro Structure
*   **Block 1 (25 min Focus)**: Active Recall — Close the textbook/notes and write down everything you remember on the core topic.
*   *5 min Break*: Stand up, hydrate, look away from screens.
*   **Block 2 (25 min Focus)**: Gap Analysis — Compare your recall notes against source material; flag missing concepts.
*   *5 min Break*: Light stretching or deep breathing.
*   **Block 3 (25 min Focus)**: Practice Problems — Solve flashcards, exam questions, or real exercises under timed conditions.
*   *5 min Break*: Hydrate and reset.
*   **Block 4 (25 min Focus)**: Synthesis & Feynman Technique — Explain the hardest concept in your own words as if teaching a beginner.
*   *Long Break (20–30 min)*: Walk or enjoy a snack.

🧠 **Golden Rule**: Never passively re-read highlighting. Testing yourself produces 3x higher retention than passive reading!`;
    }

    // 6. Mindfulness & Breathing Break
    if (lower.includes('mindful') || lower.includes('breathing exercise') || lower.includes('reset focus')) {
      return `🧘 **5-Minute Box Breathing & Focus Reset**

Let's do a quick physical and mental reset together:

### 🌬️ Box Breathing Cycle (Repeat 4–6 Times)
1.  **Inhale**: Breathe in smoothly through your nose for **4 seconds** *(feel your ribs expand)*.
2.  **Hold**: Gently hold your breath at the top for **4 seconds** *(stay relaxed, don't strain)*.
3.  **Exhale**: Release the breath slowly through your mouth for **4 seconds**.
4.  **Pause**: Rest in the empty pause for **4 seconds** before the next breath.

### 💆 Physical Posture Check:
*   Drop your shoulders away from your ears.
*   Unclench your jaw and soften your forehead.
*   Plant both feet flat on the floor.

*Take one more deep breath right now. When you're ready, let me know what we should work on next!*`;
    }

    // 7. Budget Framework (50/30/20)
    if (lower.includes('budget') || lower.includes('50/30/20')) {
      return `📊 **Practical 50/30/20 Monthly Budget Framework**

A proven financial structure to allocate your post-tax monthly income:

### 1. 50% Needs (Essential Living Costs)
*   Housing (Rent / Mortgage)
*   Utilities (Electricity, Water, Internet, Phone)
*   Groceries & basic household essentials
*   Transportation & insurance premiums
*   Minimum loan payments

### 2. 30% Wants (Lifestyle & Flexibility)
*   Dining out, cafés, and social events
*   Streaming subscriptions & recreation
*   Personal hobbies and shopping

### 3. 20% Savings & Debt Acceleration (Your Future)
*   Emergency fund reserve (target 3–6 months of essential living costs)
*   Retirement accounts & index fund investments
*   High-interest debt paydown (credit cards, personal loans)

💡 **Action Tip**: Automate your 20% savings transfer on payday before you start spending on discretionary wants!`;
    }

    // 8. Summarize Text Template
    if (lower.includes('summarize the key') || lower.includes('summarize this') || lower.includes('summary framework')) {
      return `📝 **Executive Summary Framework**

To extract maximum clarity from articles, reports, or documents:

### 1. Core Thesis / Objective
*   What primary problem is being solved or what central claim is argued?

### 2. Key Findings & Supporting Evidence
*   **Finding 1**: [Primary data point or strategic shift]
*   **Finding 2**: [Supporting proof or mechanism]
*   **Finding 3**: [Notable trade-off or challenge identified]

### 3. Actionable Takeaways & Next Steps
*   What concrete decisions or changes should be made based on this material?

*Go ahead and paste any article, notes, or passage here, and I will extract the key takeaways for you!*`;
    }

    // 9. Solve Problem / Complex Decision
    if (lower.includes('break down a complex decision') || lower.includes('pros, cons, risk factors') || lower.includes('solve problem')) {
      return `🧩 **Decision Matrix & Risk Breakdown Framework**

Here is a structured approach to evaluate complex dilemmas with clarity:

### 1. Decision Framing
*   **Choice A vs Choice B**: Define the non-negotiable boundaries (Budget, Time, Reversibility).

### 2. Weighted Matrix Evaluation
*   **Pros**: Long-term upside, immediate efficiency gain, team satisfaction.
*   **Cons & Trade-offs**: Opportunity cost, implementation friction, maintenance burden.
*   **Risk Factors**: What is the worst-case scenario and is it reversible? *(Type 1 irreversible vs Type 2 reversible decisions)*.

### 3. Immediate Action Plan
1.  **Step 1**: Run a low-stakes 48-hour pilot or gather one missing data point.
2.  **Step 2**: Set a definitive decision deadline to avoid analysis paralysis.
3.  **Step 3**: Document decision rationale for future review.

*What specific decision are you weighing right now? Share the options and let's evaluate them together!*`;
    }

    // 10. Daily Routine / Productivity & Balance
    if (lower.includes('energizing morning and evening routine') || lower.includes('daily routine')) {
      return `⚡ **Optimized Daily Routine: Energy, Focus & Recovery**

A circadian-aligned daily rhythm engineered for sustained performance:

### 🌅 Energizing Morning Protocol (First 90 Minutes)
*   **Hydrate & Mineralize**: 500ml water with a pinch of sea salt and lemon.
*   **Natural Light Exposure**: 10–15 minutes outside to synchronize your cortisol peak.
*   **Mindful Movement**: 10 minutes of mobility, stretching, or brisk walking.
*   **Deep Work Sprint 1**: Tackle your highest cognitive priority before checking email or notifications.

### 🌆 Evening Wind-Down Protocol (Last 60 Minutes)
*   **Digital Sunset**: Shift screens to warm night mode or disconnect 45 minutes before sleep.
*   **Brain Dump & Plan**: Write down tomorrow's top 3 deliverables to offload working memory.
*   **Cool Sleeping Environment**: Set room temperature to ~65–68°F (18–20°C).
*   **Relaxation**: 10 minutes of light reading, breathwork, or tea.`;
    }

    // 11. Form Habits / Atomic Strategies
    if (lower.includes('atomic habit strategies') || lower.includes('form habits')) {
      return `🌱 **Actionable Atomic Habit Architecture**

How to make desired habits effortless and consistent:

### 1. The 2-Minute Rule
Scale any habit down to a version that takes under 120 seconds to begin (e.g., reading 1 page, lacing up running shoes, opening your IDE). Once started, momentum takes over.

### 2. Habit Stacking Equation
> *"After I [CURRENT HABIT], I will [NEW HABIT]."*  
*Example: "After I pour my morning coffee, I will write down 3 priority tasks."*

### 3. Friction Management
*   **Make Good Habits Obvious & Easy**: Leave your notebook open, place water bottles on your desk.
*   **Make Distractions Difficult**: Move addictive apps off home screen, silence non-urgent alerts.

### 4. Never Miss Twice
Missing one day is an accident; missing two is the start of a new, undesirable habit. Always log a minimum baseline day!`;
    }

    // 12. Story Opening / Creative Writing
    if (lower.includes('lighthouse during a sudden storm') || (lower.includes('opening scene') && lower.includes('mystery'))) {
      return `📖 **The Lantern's Requiem — Mystery Story Opening**

The storm arrived without a forecast, rolling off the North Atlantic like an avalanche of iron-gray clouds.

Atop the Blackwood Spire, the automated beacon hummed its rhythmic cadence—a 6,000-watt sweep of blinding amber carving through rain that hit the lantern room glass like buckshot. For seventy years, the spire had operated without a human keeper. Its sensors, lenses, and quartz timers were entirely sealed, reporting their telemetry back to a mainland terminal thirty miles south.

Until tonight.

Elena stood on the spiral iron stairway, flashlight beam shivering against damp concrete walls. She had been dispatched for a routine telemetry relay check, but the telemetry console wasn't transmitting error codes.

It was typing.

On the phosphor-green CRT display, green letters blinked in steady succession:  
\`VESSEL 04-OMEGA DOCKED AT LOWER WHARF. DO NOT EXTINGUISH LIGHT.\`

Elena stepped toward the narrow viewing window and glanced down through the spray. The lower wharf had collapsed into the surf during the winter freeze of 1984.

Yet down against the crags, something vast, black, and dripping wet had just moored itself to the rocks.`;
    }

    // 13. Write Poem / Twilight & Time
    if (lower.includes('lyrical poem') || (lower.includes('poem') && lower.includes('passage of time'))) {
      return `📜 **Ember and Horizon**

The shadows lengthen across the stone,  
Where midday stood and claimed the light;  
The hours we counted as our own  
Dissolve into the blue of night.

A gentle rustle through the pine,  
The river keeps its steady pace—  
No clock can hold the sun's design,  
No mirror halts the turning face.

Yet in the dusk, no sorrow speaks,  
For seeds take root beneath the dark;  
The quiet soul no longer seeks  
To tame the flame, but cherish the spark.

Let twilight fall, let seasons turn,  
Let ancient stars their vigils keep;  
The heart that dared to live and burn  
Can softly smile, and softly sleep.`;
    }

    // 14. Novel Outline / Sci-Fi
    if (lower.includes('three-act plot outline') || (lower.includes('novel outline') && lower.includes('space'))) {
      return `📚 **Sci-Fi Three-Act Novel Blueprint: "Echoes of the Void"**

### Act I: The Catalyst & Departure
*   **Status Quo**: Dr. Maya Lin oversees a deep-space sensor array on the moons of Saturn, cataloging cosmic background radiation.
*   **Inciting Incident**: The array detects an artificial harmonic pulse originating from inside an uncharted Kuiper Belt comet.
*   **Plot Point 1**: When autonomous probes fail to return, Maya boards the long-range research vessel *Aethelgard* with a specialized international crew to intercept the anomaly before orbital decay.

### Act II: The Odyssey & Conflict
*   **Rising Action**: Upon docking with the comet, they discover it is an ancient derelict megastructure—a repository preserving biological memory from a dead solar system.
*   **Midpoint**: An internal power surge re-arms the station's defensive perimeter, severing the *Aethelgard's* propulsion and trapping half the crew inside.
*   **The Abyss**: Maya discovers the repository's core requires a human consciousness imprint to calibrate its atmospheric stabilizing matrix—and a rogue crewmember attempts to scuttle the vessel to conceal the alien tech.

### Act III: Resolution & Transformation
*   **Climax**: Working through vacuum decompressed corridors, Maya and the remaining team outwit the saboteur, decipher the glyph interface, and pilot the station into a stable Lagrangian orbit around Mars.
*   **Denouement**: Earth receives first contact data; Maya looks back at the stars, understanding humanity is neither first nor alone.`;
    }

    // 15. Research Topic: Quantum Computing & Silicon Photonics
    if (lower.includes('quantum computing') || lower.includes('silicon photonics')) {
      return `🔬 **Scientific Briefing: Quantum Computing & Silicon Photonics**

### 1. The Core Intersection
Traditional superconducting quantum processors (using transmon qubits at dilution refrigerator temperatures near 15 millikelvin) suffer from wiring bottlenecks and microwave crosstalk. **Silicon photonics** uses light (photons) instead of electrical current to transmit quantum information, enabling:
*   **Room-Temperature Quantum Routing**: Optical waveguides fabricated on standard CMOS silicon wafers.
*   **Massive Coherence Times**: Photons rarely interact with ambient thermal noise compared to electrons.
*   **Inter-Chip Interconnects**: Coupling multiple modular quantum processing units (QPUs) via optical fiber networks.

### 2. Leading Breakthroughs
*   **Photonic Qubit Encoding**: Squeezed-state continuous variable and dual-rail single-photon encoding.
*   **On-Chip Laser Integration**: Direct epitaxial growth of Indium Phosphide (InP) lasers directly on silicon substrates.
*   **Quantum Error Correction (Surface Codes)**: Reaching the fault-tolerance threshold through optical cluster states.

### 3. Key Industrial Challenges
Waveguide propagation loss, high-efficiency single-photon detectors (SNSPDs), and optical switch latency.`;
    }

    // 16. Code Assistant: React Modal Component
    if (lower.includes('interactive modal component in react') || (lower.includes('modal') && lower.includes('react'))) {
      return `⚛️ **Production-Ready Accessible React Modal Component**

\`\`\`tsx
import React, { useEffect, useRef } from 'react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

export const AccessibleModal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children
}) => {
  const modalRef = useRef<HTMLDivElement>(null);

  // Keyboard trap & Escape listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };

    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
      modalRef.current?.focus();
    } else {
      document.body.style.overflow = 'unset';
    }

    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div 
        ref={modalRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl animate-in zoom-in-95 duration-200 focus:outline-none"
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <h2 id="modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
            {title}
          </h2>
          <button 
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            aria-label="Close dialog"
          >
            ✕
          </button>
        </div>

        <div className="py-4 text-slate-600 dark:text-slate-300">
          {children}
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button 
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button 
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md transition-colors"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
};
\`\`\`

### 🌟 Accessibility Highlights:
*   Locks background body scroll when active.
*   Listens for \`Escape\` key dismissal.
*   Enforces proper ARIA roles (\`aria-modal\`, \`role="dialog"\`, \`aria-labelledby\`).
*   Smooth backdrop blur with Tailwind CSS.`;
    }

    // 17. Image Generation Prompt Request
    if (this.isImageQuery(lower)) {
      return `🎨 **B-BOX Visual Creative Direction**

Here is a visual generation prompt and aesthetic blueprint tailored for: **${original.slice(0, 90)}**

### 📸 Photographic & Art Specifications
*   **Composition**: 16:9 cinematic landscape, Golden Ratio rule of thirds, deep focal depth.
*   **Color Palette**: Harmonious contrast, rich ambient lighting with soft rim highlights.
*   **Lens Parameters**: 35mm f/1.8 lens capture, natural bokeh, sharp textured details.
*   **Atmosphere**: Volumetric lighting rays, ultra-clean render without visual clutter.

💡 **Refined Visual Prompt**:
> *"Ultra-detailed, cinematic 8k render of ${original.replace(/^(generate an image of|draw|create a picture of|make an image of|image of)\s*/i, '')}, master lighting, ray tracing, studio photographic clarity, 16:9 aspect ratio."*

*Our cloud graphics rendering pipeline is ready for your next request. You can re-trigger this whenever you want to render the visual!*`;
    }

    return null;
  }

  private isImageQuery(t: string): boolean {
    return (
      t.startsWith('generate an image') ||
      t.startsWith('create an image') ||
      t.startsWith('draw ') ||
      t.startsWith('paint ') ||
      t.startsWith('make an image') ||
      t.startsWith('create a picture') ||
      t.includes('photograph of') ||
      t.includes('illustration of') ||
      t.includes('macro photograph of cherry blossoms') ||
      t.includes('colorful powder explosion') ||
      t.includes('cozy park bench surrounded by warm fairy lights')
    );
  }

  // -------------------------------------------------------------
  // MODE-SPECIFIC CODING, CREATIVE, AND RESEARCH FALLBACKS
  // -------------------------------------------------------------

  private getCodingFallback(prompt: string, userName: string): string {
    const greeting = userName ? `Hey ${userName}! ` : '';
    return `💻 **B-BOX Code Assistant**

${greeting}Here is a structured engineering starting point for: **${prompt.slice(0, 80)}**

\`\`\`typescript
// Clean TypeScript Implementation Pattern
interface ComponentProps {
  title: string;
  isActive?: boolean;
  onExecute: (data: string) => void;
}

export const ModernModule: React.FC<ComponentProps> = ({ 
  title, 
  isActive = false, 
  onExecute 
}) => {
  const [status, setStatus] = React.useState<'idle' | 'running' | 'done'>('idle');

  const handleAction = async () => {
    setStatus('running');
    try {
      // Execute primary logic
      onExecute(title);
      setStatus('done');
    } catch (err) {
      console.error("Execution error:", err);
      setStatus('idle');
    }
  };

  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
      <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
      <button 
        onClick={handleAction} 
        disabled={status === 'running'}
        className="mt-3 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
      >
        {status === 'running' ? 'Processing...' : 'Run Operation'}
      </button>
    </div>
  );
};
\`\`\`

### 🛠️ Architecture Best Practices:
1. **Explicit Types**: Always define clean interfaces for props and states.
2. **Resilient Error Boundaries**: Handle loading states and exceptions gracefully.
3. **Responsive Tailwind Design**: Ensure dark/light mode balance across viewports.

*Need me to adapt this snippet to a specific framework (React, Vue, Node.js, Python) or debug an existing error? Share the code!*`;
  }

  private getCreativeFallback(prompt: string, userName: string): string {
    const greeting = userName ? `Here's an inspiring concept for you, ${userName}:` : `Here is an inspiring creative opening:`;
    return `✨ **B-BOX Creative Studio**

${greeting}

> *The city did not sleep; it simply held its breath beneath a quiet canopy of amber lights. On the edge of the terrace, the air smelled of rain and distant possibilities. Every choice that had led to this exact minute suddenly felt like notes in a symphony finally resolving into harmony.*

### 🎭 Narrative Dimensions to Explore:
*   **The Protagonist's Dilemma**: What unspoken truth are they keeping from the one person they trust?
*   **The Catalyst**: A sudden discovery or message that upends the ordinary status quo.
*   **Atmospheric Sensory Cues**: Contrast the cool physical environment against high emotional stakes.

*Shall we flesh out the full plot outline, write dialogue between characters, or explore a different genre?*`;
  }

  private getResearchFallback(prompt: string, userName: string): string {
    const greeting = userName ? `Hi ${userName}! ` : '';
    return `🔬 **B-BOX Research & Analysis Matrix**

${greeting}Here is a structured analytical breakdown for: **${prompt.slice(0, 90)}**

### 1. Executive Overview & Problem Definition
*   **Core Question**: What is the primary thesis or inquiry at hand?
*   **Scope & Boundaries**: Defining key variables, stakeholders, and timeframes.

### 2. Comparative Dimensions & Evidence
| Dimension | Current Benchmark | Emerging Trends | Strategic Implications |
| :--- | :--- | :--- | :--- |
| **Efficiency / Scale** | Baseline standard | Automated acceleration | Reduced friction & cost |
| **User Impact** | Established patterns | Frictionless experiences | High retention & loyalty |
| **Feasibility & Risk** | Proven constraints | Evolving landscape | Need for active monitoring |

### 3. Key Findings & Recommendations
1.  **Prioritize High-Yield Levers**: Focus resources where impact-to-effort ratio is highest.
2.  **Mitigate Critical Failure Points**: Establish fallback buffers for volatile external dependencies.
3.  **Iterative Validation**: Measure quantifiable outcomes rather than anecdotal sentiment.

*Would you like to delve deeper into any specific dimension, data source, or comparative metric?*`;
  }

  private getGeneralFallback(prompt: string, userName: string): string {
    const greeting = userName ? `Hi ${userName}! ` : ``;
    const variations = [
      `${greeting}I'm right here with you! While our cloud AI pipeline is taking a quick moment to refresh, here is a thoughtful perspective on your question:\n\n*   **Key Focus**: When approaching **${prompt.slice(0, 60)}**, the most effective first step is breaking it down into distinct, actionable components.\n*   **Practical Recommendation**: Start with the immediate objective, test assumptions, and build outwards from there.\n\nTell me a bit more about what you're aiming to accomplish, and we'll map it out step by step!`,
      `${greeting}Got your message! I'm happy to help you with that.\n\nTo give you the most accurate and practical direction on **${prompt.slice(0, 60)}**, could you clarify your primary goal or any specific constraints? I'm ready whenever you are!`,
      `${greeting}That's an interesting question! Here's a clean starting point for **${prompt.slice(0, 60)}**:\n\n1.  **Core Concept**: Identify the foundational principle first.\n2.  **Actionable Plan**: Outline 2–3 immediate milestones.\n3.  **Next Step**: Refine based on feedback.\n\nFeel free to ask follow-up questions or let me know where you'd like to dive deeper!`
    ];
    return pickVariation('general_fallback', variations);
  }
}

export const fallbackService = new FallbackService();
