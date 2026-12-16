/** Sample study material for demo mode. Original text, written for the demo. */

export const LEARNING_NOTES = `# The Science of Learning

## Why we forget

Most of what we read is gone within a week. In the 1880s Hermann Ebbinghaus memorised lists of nonsense syllables and tested himself at intervals. The pattern he found has held up ever since: memory fades quickly at first and then more slowly, a shape now called the forgetting curve.

Forgetting is not a flaw in memory but part of how it works. The brain keeps what it is asked to use and lets the rest decay. The practical question for a student is therefore not how to stop forgetting, but how to signal, again and again, that something matters.

## The spacing effect

Information is remembered better when study sessions are spread out over time rather than crammed together. Two hours of revision split across four days beats the same two hours the night before an exam, even though cramming feels more productive while you are doing it.

Spacing works because each review happens when the memory has started to fade. Pulling it back takes effort, and that effort is what strengthens it. Reviews that come too soon are easy and teach little; reviews that come too late have to start from scratch.

## Retrieval practice

Testing yourself is one of the most effective ways to learn, not only a way to measure what you know. Closing the book and writing down what you remember, answering a flashcard before turning it over, or explaining an idea to a friend all force the mind to reconstruct the material.

Re-reading and highlighting feel like learning because the text becomes familiar. Familiarity is not the same as recall. A highlight is a promise to come back; the coming back is where learning happens.

## Putting it together

- Read actively: mark the passages that carry the argument, and write a note in your own words.
- Turn key ideas into questions you can answer without looking.
- Review those questions on a schedule that stretches as you get them right.
- Keep sessions short and regular. Twenty minutes a day adds up to more than one long weekend.

## Interleaving

Mixing different kinds of problems in one session, rather than practising one type at a time, makes practice feel harder and results better. Interleaving teaches you to recognise which method a problem needs, which is exactly the skill an exam tests.

## Sleep and consolidation

Memories are stabilised during sleep, when the brain replays the day's learning. A night of sleep between study and test improves recall, and a tired brain encodes new material poorly. Revision that costs sleep is usually a bad trade.
`;

export const HIGHLIGHTS = [
  {
    quote:
      "memory fades quickly at first and then more slowly, a shape now called the forgetting curve.",
    note: "Steepest drop in the first day. Review within 24 hours.",
    color: "yellow" as const,
  },
  {
    quote:
      "Information is remembered better when study sessions are spread out over time rather than crammed together.",
    note: "",
    color: "green" as const,
  },
  {
    quote: "Pulling it back takes effort, and that effort is what strengthens it.",
    note: "Desirable difficulty. Ask in seminar whether this holds for skills, not just facts.",
    color: "blue" as const,
  },
  {
    quote: "Familiarity is not the same as recall.",
    note: "",
    color: "pink" as const,
  },
];

export const CARDS = [
  {
    front: "What is the spacing effect?",
    back: "Information is remembered better when study is spread out over time rather than massed into one session.",
  },
  {
    front: "Why does re-reading feel more effective than it is?",
    back: "The text becomes familiar, and familiarity is easily mistaken for being able to recall it.",
  },
  {
    front: "What did Ebbinghaus measure?",
    back: "How quickly he forgot lists of nonsense syllables, by testing himself at increasing intervals.",
  },
  {
    front: "Define retrieval practice.",
    back: "Learning by recalling information from memory, for example with flashcards or self-testing.",
  },
  {
    front: "What is interleaving?",
    back: "Mixing different kinds of problems in one practice session instead of practising one type at a time.",
  },
];

/** BlockNote document for the "Exam summary" page. */
export const SUMMARY_PAGE = [
  { type: "heading", props: { level: 2 }, content: "Three ideas to remember" },
  {
    type: "numberedListItem",
    content: "Forgetting follows a curve: steep at first, then flatter.",
  },
  {
    type: "numberedListItem",
    content: "Spacing reviews out beats cramming, even when it feels slower.",
  },
  {
    type: "numberedListItem",
    content: "Testing yourself teaches; re-reading mostly reassures.",
  },
  { type: "heading", props: { level: 2 }, content: "From the reading" },
  {
    type: "quote",
    content: "Pulling it back takes effort, and that effort is what strengthens it.",
  },
  {
    type: "paragraph",
    content: [
      {
        type: "text",
        text: "The Science of Learning, Spacing effect",
        styles: { italic: true, textColor: "gray" },
      },
    ],
  },
  { type: "heading", props: { level: 2 }, content: "Before the midterm" },
  { type: "checkListItem", props: { checked: true }, content: "Finish chapter 6 notes" },
  { type: "checkListItem", props: { checked: true }, content: "Make cards for key terms" },
  {
    type: "checkListItem",
    props: { checked: false },
    content: "Practice essay: why cramming fails",
  },
  { type: "checkListItem", props: { checked: false }, content: "Review all due cards daily" },
];
