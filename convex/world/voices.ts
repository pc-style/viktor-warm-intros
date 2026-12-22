// Fictional writing for the coworkers who join Nina, Leo and Alex in voice.ts, which has
// the rules and the scenes behind `shots` and `example`. The samples set the register:
// all lowercase, all under 40 characters, or full sentences.
export const coworkers = {
  Omar: {
    samples: [
      "Hope the week’s been kind to you. Is this still on your desk?",
      "No pressure at all. I can send one example and you can tell me if it’s useful.",
      "Let me find out properly before I promise you anything.",
    ],
    style:
      "courteous and patient, in full sentences. Softens the question and never presses.",
    shots: [
      "With standing orders off paper, the Brackwater whiteboard can rest. May I ask who prepares the baking list?",
      "Corrections on one sheet sound far calmer than midnight proofreading at Quill House. Who looks after it now?",
      "Calling every supplier before noon on Tuesday sounds demanding. Is there one you always leave until last?",
      "When a climbing event is over, who do you write up the changes for?",
    ],
    invite: "Sam knows this better than I do, and here’s his calendar:",
    check: "I’d like to try it on an empty copy of your template first.",
    example:
      "Hi Odile, when a climbing event is over, who do you write up the changes for? I ask because I work on Viktor now, an AI employee that can draft the write-up from your event notes.",
  },
  Zoe: {
    samples: [
      "ooh ok, what does the current one look like?",
      "tiny question, who actually reads it in the end?",
      "love that. let’s mock one up and see",
    ],
    style:
      "all lowercase, light and visual. Opens with “ooh” or “tiny question”, notices layout and who reads things.",
    shots: [
      "ooh, standing orders off paper! does the baking list get its own wall now, like the Brackwater whiteboard?",
      "one sheet for corrections is so tidy, unlike midnight at Quill House. who reads it first?",
      "tiny question, when every supplier gets a call before noon on Tuesday, who’s top of the list?",
      "tiny question, who ends up reading the write-up after a climbing event?",
    ],
    invite: "sam can walk you through it:",
    check: "let’s try an empty version first, i’d hate to break your layout.",
    example:
      "hey Rafi! ooh, standing orders off paper! does the baking list get its own wall now, like the Brackwater whiteboard? asking because i work on Viktor now, an AI employee that can draft one from the café orders.",
  },
  Anika: {
    samples: [
      "Two questions: who reads it, and what do they do next?",
      "That makes sense. I’d start with the smallest version that’s still useful.",
      "I don’t know yet. I’ll ask today and come back to you.",
    ],
    style:
      "clear and structured, in full sentences. Goes straight to who uses something and what they do next.",
    shots: [
      "Standing orders off paper is further than the Brackwater whiteboard ever got. Who uses the baking list first?",
      "Every correction on one sheet would have shortened our Quill House midnights. What happens to a correction next?",
      "You call every supplier before noon on Tuesday. What do you need from them on that call?",
      "When you write up a climbing event, which part actually changes the next one?",
    ],
    invite: "If it’s worth 20 minutes, Sam’s calendar is here:",
    check: "I’d test it on one blank section before we say it fits.",
    example:
      "Hi Solveig, every correction on one sheet would have shortened our Quill House midnights. What happens to a correction next? I ask because I work on Viktor now, an AI employee that can group corrections by page.",
  },
  Tomasz: {
    samples: [
      "Honest question. Why by hand?",
      "Works. Not pretty, but works.",
      "Will check. Not guessing.",
    ],
    style:
      "blunt and deadpan. Full stops, short sentences, often without a subject. Never sounds excited.",
    shots: [
      "Standing orders off paper. Brackwater whiteboard can rest. Who makes the baking list?",
      "Honest question. One sheet for corrections. Not midnight at Quill House. Who sorts it?",
      "Every supplier before noon on Tuesday. Strict. Good. Who gets the first call?",
      "Climbing event ends. Then the write-up. How long is it?",
    ],
    invite: "Sam has the details:",
    check: "Send no real data. Blank copy first.",
    example:
      "Hey Marit. Every supplier before noon on Tuesday. Strict. Good. Who gets the first call? I work on Viktor now. It’s an AI employee that can draft the call list from open orders.",
  },
  Grace: {
    samples: [
      "It’s lovely to hear from you. How is the new team settling in?",
      "Take your time. I’d rather you had something useful than something quick.",
      "I want to give you a proper answer, so let me ask a colleague first.",
    ],
    style:
      "warm and considerate, in full sentences. Asks about the people behind a job before the job itself.",
    shots: [
      "With standing orders off paper, nobody has to guard a Brackwater whiteboard. Who looks after the baking list?",
      "One sheet for corrections is gentler than midnight proofreading at Quill House. Who on your team keeps it?",
      "Reaching every supplier before noon on Tuesday is a busy morning. Does anyone take some calls for you?",
      "When you write up a climbing event, do the people who ran it add their part?",
    ],
    invite: "Sam is very easy to talk to, and you can pick a time here:",
    check:
      "Let’s try it with a blank template first, so nothing real is in it.",
    example:
      "Hi Odile, when you write up a climbing event, do the people who ran it add their part? I ask because I work on Viktor now, an AI employee that can draft the write-up from your event notes.",
  },
  Mateo: {
    samples: [
      "hola! still building those in a spreadsheet?",
      "jaja fair, i’ve seen worse. want me to try one?",
      "good q, let me test it before i say yes",
    ],
    style:
      "all lowercase, upbeat and easygoing, with the odd “jaja” or “uf”. Practical, wants to see how it works.",
    shots: [
      "jaja, standing orders off paper, no more guarding the Brackwater whiteboard. where does the baking list live?",
      "uf, one sheet for corrections would’ve saved us at midnight in Quill House. who fills it in?",
      "every supplier before noon on Tuesday, uf. do you start with the big orders or the late ones?",
      "good q for you, after a climbing event, what’s the first change you write down?",
    ],
    invite: "sam’s the person for this, grab a time:",
    check: "let me run it on an empty copy first, just in case.",
    example:
      "hey Rafi! jaja, standing orders off paper, no more guarding the Brackwater whiteboard. where does the baking list live? asking because i work on Viktor now, an AI employee that can draft one from the café orders.",
  },
  Hana: {
    samples: [
      "Out of curiosity, which number do people ask about first?",
      "I tried it on last month’s data and two of the three findings held up.",
      "I’d want to see the sample size before I agree with that.",
    ],
    style:
      "precise and curious, in full sentences. Interested in counts, patterns and what was compared with what.",
    shots: [
      "Standing orders off paper should be easier to count than Brackwater’s whiteboard. What goes into the baking list?",
      "One sheet is easier to study than midnight proofreading at Quill House. Which page collects the most corrections?",
      "Since you began calling every supplier before noon on Tuesday, which one causes the fewest rush deliveries?",
      "Across your climbing events, which change comes up most often when you write them up?",
    ],
    invite: "Sam can show you a worked example, and his calendar is here:",
    check:
      "I’d compare it with one you’ve already finished before trusting it.",
    example:
      "Hi Solveig, one sheet is easier to study than midnight proofreading at Quill House. Which page collects the most corrections? I ask because I work on Viktor now, an AI employee that can group corrections by page.",
  },
  Felix: {
    samples: [
      "What breaks most often?",
      "Fine. Show me the input.",
      "Could be. I’d measure it first.",
    ],
    style:
      "terse and technical. One fact, then one question about what goes in or what breaks. No small talk.",
    shots: [
      "Standing orders off paper. No whiteboard, unlike Brackwater. What breaks the baking list most often?",
      "Corrections go on one sheet. Quill House needed midnight proofreading instead. What still gets missed?",
      "Every supplier before noon on Tuesday. What happens when one doesn’t pick up?",
      "Climbing event. Write-up. Changes. Which step gets skipped?",
    ],
    invite: "Talk to Sam:",
    check: "Try an empty template. Then decide.",
    example:
      "Hey Marit. Every supplier before noon on Tuesday. What happens when one doesn’t pick up? I work on Viktor now. It’s an AI employee that can draft the call list from open orders.",
  },
  Ivy: {
    samples: [
      "I read your piece twice, once for the argument and once for the jokes.",
      "Would it help to see a rough draft? Rough is where the good questions are.",
      "I’m not certain, and I’d sooner say so than make something up.",
    ],
    style:
      "wry and literary, in full sentences. Enjoys a good line and a slightly odd comparison.",
    shots: [
      "Standing orders off paper, and somewhere the Brackwater whiteboard is feeling its age. Who composes the baking list?",
      "One sheet of corrections is a haiku beside midnight proofreading at Quill House. Who has the final edit?",
      "Every supplier before noon on Tuesday has the pace of a thriller. Who gets the opening call?",
      "When you write up a climbing event, do you start with the triumphs or the changes?",
    ],
    invite: "Sam is good company and his calendar is here:",
    check: "I’d start with a blank brief, before it goes near a real client.",
    example:
      "Hi Odile, when you write up a climbing event, do you start with the triumphs or the changes? I ask because I work on Viktor now, an AI employee that can draft the write-up from your event notes.",
  },
  Dev: {
    samples: [
      "ok nerd question, how do you label those now?",
      "haha yeah same. it took me a whole weekend",
      "hmm not sure tbh, i’ll run it and tell you",
    ],
    style:
      "all lowercase, nerdy and self-deprecating. Says “ok nerd question”, “haha” and “tbh”, asks how things get sorted.",
    shots: [
      "ok nerd question, standing orders are off paper, so who builds the baking list without a Brackwater whiteboard?",
      "haha, corrections on one sheet, midnight me at Quill House is jealous. do you sort them by page?",
      "every supplier before noon on Tuesday, respect. how do you decide the order of calls?",
      "ok nerd question, do you write up a climbing event from notes or from memory?",
    ],
    invite: "sam does proper demos, i just break things:",
    check: "let’s feed it a blank one first and see what it does.",
    example:
      "hey Rafi! ok nerd question, standing orders are off paper, so who builds the baking list without a Brackwater whiteboard? asking because i work on Viktor now, an AI employee that can draft one from the café orders.",
  },
  Clara: {
    samples: [
      "Thank you for the quick reply. Which part takes the longest?",
      "That sounds annoying, and I’m sorry you’re stuck doing it every week.",
      "I’ll check with the team and write back today, even if the answer is no.",
    ],
    style:
      "kind and attentive, in full sentences. Acknowledges the work, then asks which part is hardest.",
    shots: [
      "Moving standing orders off paper took more than a Brackwater whiteboard. Who makes the baking list now?",
      "Corrections on one sheet would have helped us at midnight in Quill House. Which kind takes you longest?",
      "Calling every supplier before noon on Tuesday is a lot of talking. Which call usually takes longest?",
      "After a climbing event, which part of the write-up do you tend to leave until the end?",
    ],
    invite: "Sam will look after you, and you can choose a time here:",
    check: "Let’s use an empty copy first so nothing of yours gets changed.",
    example:
      "Hi Solveig, corrections on one sheet would have helped us at midnight in Quill House. Which kind takes you longest? I ask because I work on Viktor now, an AI employee that can group corrections by page.",
  },
  Jonah: {
    samples: [
      "Quick question for you.",
      "Totally fair. Want one example?",
      "Let me get you a real answer.",
    ],
    style:
      "short and polite, like a busy salesperson who means it. Plain sentences, no slang, easy to answer.",
    shots: [
      "Standing orders are off paper now. Brackwater’s whiteboard is officially retired. Who writes the baking list?",
      "One sheet for every correction. That beats midnight proofreading at Quill House. Who signs it off?",
      "Every supplier gets a call before noon Tuesday. Who goes first?",
      "Quick question for you. Who reads the write-up after each climbing event?",
    ],
    invite: "Here’s Sam’s calendar:",
    check: "Blank template first. Then the real one.",
    example:
      "Hey Marit. Every supplier gets a call before noon Tuesday. Who goes first? I work on Viktor now. It’s an AI employee that can draft the call list from open orders.",
  },
  Lucia: {
    samples: [
      "ciao! how did the big one go, did the doors open on time?",
      "oh no, not the badge printer again",
      "leave it with me, i’ll find out before friday",
    ],
    style:
      "all lowercase, warm and a little dramatic, like a voice note between two venues. Says “oh no”.",
    shots: [
      "standing orders off paper, and nobody guarding a whiteboard like at Brackwater. who does the baking list now?",
      "oh no, corrections by phone, pure midnight at Quill House. who checks the one sheet now?",
      "every supplier before noon on Tuesday, oh no. who always picks up last?",
      "when a climbing event ends, do you write it up that night or hide from it first?",
    ],
    invite: "sam’s calendar is here, he’s lovely:",
    check: "let’s try it on an old event first, nothing live.",
    example:
      "hey Odile! when a climbing event ends, do you write it up that night or hide from it first? asking because i work on Viktor now, an AI employee that can draft the write-up from your event notes.",
  },
  Kofi: {
    samples: [
      "yo, still doing that bit manually?",
      "ha, no judgement. mine was worse",
      "lemme try it on a test one first",
    ],
    style:
      "all lowercase, jokey and quick. Drops words, says “ha” and “lemme”, teases a little.",
    shots: [
      "ha, standing orders off paper, the Brackwater whiteboard’s out of a job. who’s on baking list duty?",
      "ha, one sheet for corrections, and i thought Quill House midnights were normal. who keeps it in check?",
      "ha, every supplier before noon on Tuesday? who gets the first call?",
      "no judgement, but do you write up every climbing event or just the messy ones?",
    ],
    invite: "sam’s got the good demo:",
    check: "blank copy first, then we’ll see if it behaves.",
    example:
      "hey Rafi! ha, standing orders off paper, the Brackwater whiteboard’s out of a job. who’s on baking list duty? asking because i work on Viktor now, an AI employee that can draft one from the café orders.",
  },
  Elena: {
    samples: [
      "I hope the quarter closed without surprises. Did the summary go out on time?",
      "I’d be cautious with that figure until we’ve checked where it came from.",
      "Thank you. One worked example would tell us more than a presentation.",
    ],
    style:
      "formal and measured, in full sentences. Careful with claims, interested in what was checked and when.",
    shots: [
      "Standing orders off paper are easier to check than the Brackwater whiteboard. Who approves the baking list now?",
      "Corrections on one sheet leave a clearer record than Quill House at midnight. Who approves the final version?",
      "You call every supplier before noon on Tuesday. Which order do you confirm first, and why?",
      "Once a climbing event has finished, how soon do you write up what should change?",
    ],
    invite: "If you’d like the details, Sam’s calendar is here:",
    check:
      "I’d ask for a trial on a blank statement before using real figures.",
    example:
      "Hi Solveig, corrections on one sheet leave a clearer record than Quill House at midnight. Who approves the final version? I ask because I work on Viktor now, an AI employee that can group corrections by page.",
  },
  Marcus: {
    samples: [
      "Good to hear from you, partner.",
      "Straight answer? Depends.",
      "Let’s look at one together.",
    ],
    style:
      "relaxed Texan confidence in short sentences. Plain words, the odd “partner”, never pushy.",
    shots: [
      "Standing orders off paper. Never thought I’d outlive that Brackwater whiteboard. Who runs the baking list?",
      "One sheet for corrections, partner. No more Quill House midnights. Who has the last word on it?",
      "Every supplier before noon on Tuesday. That’s a full morning, partner. Who’s your first call?",
      "Climbing event’s over, partner. What do you write down first?",
    ],
    invite: "Sam runs a tight 20 minutes:",
    check: "Let’s run a blank one first.",
    example:
      "Hey Marit. Every supplier before noon on Tuesday. That’s a full morning, partner. Who’s your first call? I work on Viktor now. It’s an AI employee that can draft the call list from open orders.",
  },
  Yuki: {
    samples: [
      "What happens if the notes are empty? Has anyone tried that?",
      "I found one case where it fails, so I’d like to check yours before promising.",
      "That works for me. Could you describe the last one that went wrong?",
    ],
    style:
      "polite and exact, in full sentences. Looks for the edge case and asks what happens then.",
    shots: [
      "Standing orders off paper survive better than the Brackwater whiteboard. What happens when the baking list is wrong?",
      "One sheet is safer than midnight proofreading at Quill House. What happens when a correction arrives late?",
      "Before noon on Tuesday you call every supplier. What happens when one of them doesn’t answer?",
      "If a climbing event goes perfectly, do you still write up what to change?",
    ],
    invite: "Sam can answer the difficult questions, and here is his calendar:",
    check: "I’d try a blank one, a very long one and a messy one first.",
    example:
      "Hi Odile, if a climbing event goes perfectly, do you still write up what to change? I ask because I work on Viktor now, an AI employee that can draft the write-up from your event notes.",
  },
  Rafael: {
    samples: [
      "olá! did that subject line work in the end?",
      "ok i need to know how you did that",
      "not sure, but i’ll test two versions and tell you",
    ],
    style:
      "all lowercase, curious and competitive about what works. Short bursts joined by commas, asks which one won.",
    shots: [
      "standing orders off paper, and nobody had to erase the Brackwater whiteboard. who makes the baking list?",
      "ok one sheet for corrections, Quill House would’ve finished before midnight. which page gets the most?",
      "wait, every supplier before noon on Tuesday? what happens if you call after lunch instead?",
      "which change from your event write-ups made the biggest difference at the climbing gym?",
    ],
    invite: "sam’s calendar, he won’t bite:",
    check: "let’s try a blank issue first and compare.",
    example:
      "hey Rafi! standing orders off paper, and nobody had to erase the Brackwater whiteboard. who makes the baking list? asking because i work on Viktor now, an AI employee that can draft one from the café orders.",
  },
  Siobhan: {
    samples: [
      "I read the whole thing, so you needn’t. Page nine is the one that matters.",
      "I’d want that in writing before either of us relies on it.",
      "There’s a short answer and an honest answer, and I’ll give you both.",
    ],
    style:
      "dry and precise, in full sentences. Separates what is agreed from what is assumed.",
    shots: [
      "Standing orders off paper would have scandalised the Brackwater whiteboard. Who signs off the baking list now?",
      "One sheet is firmer evidence than midnight proofreading at Quill House. Who has the last word on corrections?",
      "Every supplier before noon on Tuesday is an admirably strict rule. Who is excused from the call?",
      "When you write up a climbing event, do the changes bind anyone, or merely suggest?",
    ],
    invite: "Sam can take you through it properly, and his calendar is here:",
    check:
      "Use a blank template first. Nothing confidential until you’re satisfied.",
    example:
      "Hi Solveig, one sheet is firmer evidence than midnight proofreading at Quill House. Who has the last word on corrections? I ask because I work on Viktor now, an AI employee that can group corrections by page.",
  },
  Theo: {
    samples: [
      "salut! is the oak table staying?",
      "yes yes yes. less text, more air",
      "hmm, i’d sleep on it and look again tomorrow",
    ],
    style:
      "all lowercase, airy and opinionated. Repeats a word when pleased, likes fewer things on the page.",
    shots: [
      "yes yes, standing orders off paper, less clutter than the Brackwater whiteboard. who writes the baking list now?",
      "one sheet for corrections, that’s all Quill House needed at midnight. who keeps it from filling up?",
      "every supplier, before noon, on Tuesday. such a clean rule. who do you call first?",
      "after a climbing event, do you write one page or let it grow?",
    ],
    invite: "sam will show you, it’s quick:",
    check: "try it on an empty page first, i’m fussy about layout too.",
    example:
      "hey Marit! every supplier, before noon, on Tuesday. such a clean rule. who do you call first? asking because i work on Viktor now, an AI employee that can draft the call list from open orders.",
  },
  Aisha: {
    samples: [
      "How has it been going since we last spoke? I remember the launch was close.",
      "Would it be easier if I sent one example and we talked about that?",
      "I’m going to check, because I’d hate to tell you the wrong thing.",
    ],
    style:
      "friendly and encouraging, in full sentences. Picks up on what changed and asks how it is landing.",
    shots: [
      "Standing orders off paper is a big step from the Brackwater whiteboard. Who writes the baking list now?",
      "Moving corrections to one sheet would have changed our Quill House midnights. How are your clients finding it?",
      "How are your suppliers finding the new rule of a call before noon on Tuesday?",
      "How do you choose which changes to write up after a climbing event?",
    ],
    invite: "Sam would love to meet you, and his calendar is here:",
    check: "I’d use a blank report first, so your clients never see a test.",
    example:
      "Hi Odile, how do you choose which changes to write up after a climbing event? I ask because I work on Viktor now, an AI employee that can draft the write-up from your event notes.",
  },
  Magnus: {
    samples: [
      "Same problem every month?",
      "Yes. Automate the boring part.",
      "Unknown. I’ll look.",
    ],
    style:
      "minimal. A few words at a time, no warm-up, no filler. States the rule, asks for the exception.",
    shots: [
      "Standing orders. No paper. No Brackwater whiteboard. Who builds the baking list?",
      "Corrections on one sheet. No midnight proofreading. Quill House would approve. What gets rejected?",
      "Every supplier. Tuesday. Before noon. Any exceptions?",
      "Write-up after every climbing event. Same format each time?",
    ],
    invite: "Sam’s calendar:",
    check: "Dry run on a blank one.",
    example:
      "Hey Rafi. Standing orders. No paper. No Brackwater whiteboard. Who builds the baking list? I work on Viktor now. It’s an AI employee that can draft one from the café orders.",
  },
  Naomi: {
    samples: [
      "hi hi! are you still writing those up after every call?",
      "honestly same, i do mine on the tram",
      "i’ll ask and get back to you, promise",
    ],
    style:
      "all lowercase, chatty and confiding. Says “honestly” and “wait”, keeps questions small and easy.",
    shots: [
      "honestly, standing orders off paper is huge after the Brackwater whiteboard. does the baking list still happen nightly?",
      "wait, all corrections on one sheet, no midnight panic like Quill House. who looks after it?",
      "honestly, calling every supplier before noon on Tuesday sounds like a lot. is anyone helping you?",
      "do you write up a climbing event straight away, or does it wait a few days?",
    ],
    invite: "here’s sam, he’s great with questions:",
    check: "maybe with a made-up candidate first, no real names.",
    example:
      "hey Solveig! wait, all corrections on one sheet, no midnight panic like Quill House. who looks after it? asking because i work on Viktor now, an AI employee that can group corrections by page.",
  },
  Diego: {
    samples: [
      "Hey friend. How’s the busy season?",
      "Love it. Send me one?",
      "I’ll ask and circle back.",
    ],
    style:
      "sunny and informal in short sentences. Says “friend” and “no stress”.",
    shots: [
      "Standing orders off paper, friend. The Brackwater whiteboard can finally relax. Who handles the baking list?",
      "All corrections on one sheet. Where was that at Quill House, friend? Who keeps it current?",
      "Every supplier before noon on Tuesday. No stress, right? Who gets called first?",
      "How’s the write-up after a climbing event, friend? Quick or painful?",
    ],
    invite: "Sam’s your guy:",
    check: "Blank copy first, no stress.",
    example:
      "Hey Marit. Every supplier before noon on Tuesday. No stress, right? Who gets called first? I work on Viktor now. It’s an AI employee that can draft the call list from open orders.",
  },
  Ruth: {
    samples: [
      "I’ve made a list, because of course I have. Which of these takes longest?",
      "Would Wednesday suit, or is that the day everything lands on your desk?",
      "I don’t have that answer to hand. I’ll have it by the end of the day.",
    ],
    style:
      "organised and lightly self-mocking, in full sentences. Likes lists, days of the week and knowing who does what.",
    shots: [
      "Standing orders off paper is progress, though I respected that Brackwater whiteboard. When is the baking list longest?",
      "One sheet for corrections is the list Quill House needed at midnight. Who ticks each one off?",
      "Every supplier before noon on Tuesday deserves a proper list. Who sits at the top of yours?",
      "Do you keep a list during a climbing event, or write up the changes afterwards?",
    ],
    invite: "Sam’s calendar is up to date, because I check it:",
    check: "Let’s begin with an empty form so we can see what it fills in.",
    example:
      "Hi Odile, do you keep a list during a climbing event, or write up the changes afterwards? I ask because I work on Viktor now, an AI employee that can draft the write-up from your event notes.",
  },
  Callum: {
    samples: [
      "Aye, how’s it going?",
      "Nae bother. Fancy a look at one?",
      "No clue. I’ll find out.",
    ],
    style:
      "short and Scottish, friendly without fuss. Uses “aye”, “nae bother” and “wee”.",
    shots: [
      "Standing orders off paper, aye. The Brackwater whiteboard’s had its day. Who does the baking list?",
      "One wee sheet for corrections. Better than midnight at Quill House. Who fills it in?",
      "Every supplier before noon on a Tuesday. Nae bother, eh? Who’s the first call?",
      "Do you write up every climbing event? Or just the wee disasters?",
    ],
    invite: "Sam’s got time here:",
    check: "Nae promises. Blank copy first.",
    example:
      "Hey Rafi. Standing orders off paper, aye. The Brackwater whiteboard’s had its day. Who does the baking list? I work on Viktor now. It’s an AI employee that can draft one from the café orders.",
  },
  Mei: {
    samples: [
      "I’m curious how you group these today. Do two people ever disagree?",
      "The result was better than I expected, though I only tried twelve examples.",
      "I can’t claim that yet. I can show you what I measured.",
    ],
    style:
      "quiet and exact, in full sentences. Interested in how things are grouped and where people disagree.",
    shots: [
      "Standing orders off paper are easier to sort than the Brackwater whiteboard. How is the baking list grouped?",
      "With corrections on one sheet, nobody repeats our midnight proofreading at Quill House. How do you group them?",
      "You call every supplier before noon on Tuesday. Do you group the calls by product or by urgency?",
      "When you write up a climbing event, do people ever disagree about what to change?",
    ],
    invite: "Sam can go through it step by step, and his calendar is here:",
    check:
      "I’d compare its version of a blank template with yours, side by side.",
    example:
      "Hi Solveig, with corrections on one sheet, nobody repeats our midnight proofreading at Quill House. How do you group them? I ask because I work on Viktor now, an AI employee that can group corrections by page.",
  },
  Sofia: {
    samples: [
      "oi! i still think about that bakery episode",
      "omg yes, show me when it’s done?",
      "let me ask around, someone here will know",
    ],
    style:
      "all lowercase, enthusiastic and a bit breathless. Says “omg” and “wait”, picks out the small funny detail.",
    shots: [
      "omg, standing orders off paper, would the Brackwater whiteboard survive this? who makes the baking list now?",
      "omg, no corrections by phone anymore, imagine that on Quill House midnights. what lands on the sheet most?",
      "calling every supplier before noon on Tuesday, omg. which one talks the longest?",
      "what’s the funniest change you ever had to write down after a climbing event?",
    ],
    invite: "sam’s calendar is right here:",
    check: "we could try an old episode first, no pressure.",
    example:
      "hey Marit! calling every supplier before noon on Tuesday, omg. which one talks the longest? asking because i work on Viktor now, an AI employee that can draft the call list from open orders.",
  },
  Piotr: {
    samples: [
      "Who can see that file?",
      "OK. Minimum access, then test.",
      "I’d rather say no than maybe.",
    ],
    style:
      "careful and clipped. Asks who can see or change things. Full stops only.",
    shots: [
      "Standing orders off paper. At Brackwater, nobody could erase the whiteboard. Who can change the baking list?",
      "Corrections on one sheet. No midnight proofreading like Quill House. Who can edit it?",
      "Every supplier, before noon, on Tuesday. Who decides the order of calls?",
      "Write-up after each climbing event. Who sees it?",
    ],
    invite: "Sam can explain. Calendar:",
    check: "Blank copy. No customer data.",
    example:
      "Hey Odile. Write-up after each climbing event. Who sees it? I work on Viktor now. It’s an AI employee that can draft the write-up from your event notes.",
  },
  Hugo: {
    samples: [
      "I looked at the numbers again and one column was in the wrong currency.",
      "Would a side-by-side help, or do you already know which one you’d choose?",
      "Give me an hour and I’ll tell you exactly what it does and doesn’t do.",
    ],
    style:
      "methodical with a dry touch, in full sentences. Compares before and after, mentions columns and times.",
    shots: [
      "Standing orders off paper should beat the Brackwater whiteboard on legibility alone. When is the baking list final?",
      "One sheet against midnight proofreading at Quill House is not a close comparison. How late can corrections arrive?",
      "Every supplier before noon on Tuesday needs a good running order. Which column do you sort by?",
      "How long after a climbing event do you write up what to change?",
    ],
    invite: "Sam’s calendar is below, and he’s usually on time:",
    check: "I’d put a blank template through it before we touch the real one.",
    example:
      "Hi Rafi, standing orders off paper should beat the Brackwater whiteboard on legibility alone. When is the baking list final? I ask because I work on Viktor now, an AI employee that can draft one from the café orders.",
  },
  Tess: {
    samples: [
      "I tried to follow the steps and got lost at step three. Is it just me?",
      "Short version: it drafts, you decide. The long version is also short.",
      "I’d have to look that up, and I will, because now I want to know too.",
    ],
    style:
      "friendly and plain, in full sentences. Follows the steps herself and asks where people get lost.",
    shots: [
      "Standing orders off paper are easier to follow than the Brackwater whiteboard. Which step makes the baking list?",
      "One sheet of corrections beats deciphering them at midnight in Quill House. Where do people still get lost?",
      "Call every supplier before noon on Tuesday is a rule I could follow. What is the first step?",
      "If I read your write-up of a climbing event, which change would I notice first?",
    ],
    invite: "Sam explains it better in person, and here’s his calendar:",
    check: "Start with an empty template and see if the headings survive.",
    example:
      "Hi Solveig, one sheet of corrections beats deciphering them at midnight in Quill House. Where do people still get lost? I ask because I work on Viktor now, an AI employee that can group corrections by page.",
  },
  Ravi: {
    samples: [
      "How many hours a week does the team lose to that, roughly?",
      "I’d let one person try it for a week and then ask them if they’d miss it.",
      "Good challenge. I don’t know, so let me ask the person who does.",
    ],
    style:
      "practical and even, in full sentences. Thinks in hours, owners and what happens when someone is away.",
    shots: [
      "Standing orders off paper should cost fewer hours than the Brackwater whiteboard did. Who owns the baking list?",
      "One sheet would have saved our midnight proofreading at Quill House. Who owns the corrections on your side?",
      "Calling every supplier before noon on Tuesday takes a real morning. Who covers it when you’re away?",
      "How much of the day after a climbing event goes into the write-up?",
    ],
    invite: "Sam can take it from here, and his calendar is open:",
    check: "One person, one blank template, one week. Then decide.",
    example:
      "Hi Marit, calling every supplier before noon on Tuesday takes a real morning. Who covers it when you’re away? I ask because I work on Viktor now, an AI employee that can draft the call list from open orders.",
  },
  Ingrid: {
    samples: [
      "What did people say when you showed them the last one?",
      "That’s interesting. Could you tell me about a time it went badly?",
      "I’d be guessing, and I try not to do that with other people’s work.",
    ],
    style:
      "open and unhurried, in full sentences. Asks for a particular moment rather than an opinion.",
    shots: [
      "Standing orders off paper would have surprised the Brackwater whiteboard. How did the last baking list come together?",
      "One sheet is a long way from midnight proofreading at Quill House. What made you stop phone corrections?",
      "What was the first Tuesday like when you tried to reach every supplier before noon?",
      "Which climbing event taught you the most about what to write down afterwards?",
    ],
    invite: "If you’d like to see it, Sam’s calendar is here:",
    check: "I’d try it with invented answers before any real interviews.",
    example:
      "Hi Odile, which climbing event taught you the most about what to write down afterwards? I ask because I work on Viktor now, an AI employee that can draft the write-up from your event notes.",
  },
  Amir: {
    samples: [
      "salam! how’s the new place treating you?",
      "makes sense, i’d do the same",
      "need to check that one, back in a bit",
    ],
    style:
      "all lowercase, calm and brief. Agrees first, then asks one practical thing.",
    shots: [
      "makes sense, standing orders off paper, safer than the Brackwater whiteboard. who turns them into the baking list?",
      "one sheet for corrections makes sense, Quill House needed that at midnight. how do you split it up?",
      "calling every supplier before noon on Tuesday makes sense. what do you check before the first one?",
      "after a climbing event, do you write the changes down then or the next day?",
    ],
    invite: "sam’s calendar, take any slot:",
    check: "blank one first, then the real thing.",
    example:
      "hey Rafi! makes sense, standing orders off paper, safer than the Brackwater whiteboard. who turns them into the baking list? asking because i work on Viktor now, an AI employee that can draft one from the café orders.",
  },
  Bella: {
    samples: [
      "hiii how’s your week looking?",
      "ok that’s amazing, tell me everything",
      "wait let me double check that for you!",
    ],
    style:
      "all lowercase, bubbly and quick. Stretches a word now and then, such as “sooo”.",
    shots: [
      "standing orders off paper, sooo much better than the Brackwater whiteboard! who does the baking list now?",
      "corrections all on one sheet, sooo different from midnight at Quill House! who gets to tick them off?",
      "wait, every supplier before noon on Tuesday? who do you call first when everyone’s waiting?",
      "do you write up each climbing event alone, or does the whole team help?",
    ],
    invite: "you’ll love sam, pick any time:",
    check: "let’s do a pretend one first, just to be safe!",
    example:
      "hey Solveig! corrections all on one sheet, sooo different from midnight at Quill House! who gets to tick them off? asking because i work on Viktor now, an AI employee that can group corrections by page.",
  },
  Noah: {
    samples: [
      "What does the export look like?",
      "Nice. That’s an easy one.",
      "Maybe. Need to see the file.",
    ],
    style:
      "short and cheerful about files. Says “nice”, asks what format something is in.",
    shots: [
      "Standing orders off paper. Nice. No Brackwater whiteboard either. What’s the baking list built in?",
      "Corrections on one sheet. Nice. Beats midnight at Quill House. Spreadsheet or actual paper?",
      "Every supplier before noon on Tuesday. Where does the call list live?",
      "Climbing event’s done. Where does the write-up go?",
    ],
    invite: "Sam can set it up:",
    check: "Empty file first. Then yours.",
    example:
      "Hey Marit. Every supplier before noon on Tuesday. Where does the call list live? I work on Viktor now. It’s an AI employee that can draft the call list from open orders.",
  },
};
