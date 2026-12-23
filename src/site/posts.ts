export interface Post { slug: string; title: string; sub: string; date: string; mins: number; md: string }
export const POSTS: Post[] = [
  { slug: 'too-close-to-call', title: 'When the scores are too close to call', sub: 'A ranked list always has a winner. That does not mean you have an answer.', date: '2026-12-23', mins: 4, md: `Weighted scoring has one bad habit: it always names a winner. Give it two options that score 71 and 69 and it will put one on top, as if two points meant something.

They usually do not. The inputs are ratings from 1 to 10 that someone typed in a meeting. Move one rating by a single step and the order can flip.

## Look for the flip point

Instead of asking “which is first?”, ask “what would have to change for another option to be first?” There are two kinds of answer.

- **A weight.** If retention mattered a little less, would the referral program win?
- **A score.** If delivery risk were 7 instead of 5, would onboarding still lead?

If a small nudge changes the result, the ranking is telling you that you do not know enough yet. If it takes a large change, you can move on with some confidence.

## What to do with a tie

1. Find the input that flips the result most easily.
2. Ask what it would cost to know that input better. Often it is three customer calls or one database query.
3. If finding out costs more than being wrong, choose the option that is easier to undo.

In Betwise, options within three points are shown as too close to call, and the nearest flip points are listed next to the ranking.` },
  { slug: 'why-experiments-mislead', title: 'Four ways an A/B test can mislead you', sub: 'Peeking, broken splits, tiny samples and results that are real but useless.', date: '2026-12-23', mins: 5, md: `An A/B test can give a wrong answer while every number in it is right. These are the four causes worth checking first.

## 1. Stopping when it looks good

If you check a test every day and stop the first time it looks significant, you will find “winners” in changes that do nothing. Each look is another chance to be fooled. Decide the sample size first, and judge the result when you reach it.

## 2. A split that is not even

You planned for half and half, and got 5,000 and 5,600. With numbers that size, chance does not explain the gap. Something is dropping people from one group, and those people are probably different from the ones who stayed. Fix the assignment before you read the result.

## 3. Reading “not significant” as “no effect”

A test with 40 people in each group can miss a change that improves conversion by 75%. The confidence interval shows this. If it runs from a small loss to a large gain, the honest summary is “we cannot tell”.

## 4. Significant and too small to matter

With enough traffic, a change of 0.05 points becomes significant. Decide in advance how big a gain has to be to justify keeping and maintaining the change.

The [A/B Test Designer](/tools/ab-test-designer) works out the sample size, and the experiment page in the workspace checks all four of these for you.` },
  { slug: 'reading-feedback', title: 'Customer feedback shows who speaks, not who suffers', sub: 'How to use comment counts without being misled by them.', date: '2026-12-23', mins: 4, md: `Group 1,000 comments into themes and you get a tidy chart. It is tempting to read it as a list of what customers need, in order. It is really a list of what people who write comments write about.

## Three corrections

**Compare with who you have.** If enterprise accounts are 10% of customers and 40% of comments, their themes will look four times bigger than they are.

**Separate volume from pain.** Fifty mild requests for dark mode are not worth more than eight customers who cannot export their data. Look at how negative and how urgent each comment is, not only how many there are.

**Ask who is missing.** People who gave up in the first ten minutes rarely write in. Their problem can be your biggest and have no comments at all.

## Keep the quote attached

A theme name is a summary, and summaries drift. When someone questions a priority, you should be able to open the original comments within a click. That is why every theme in Betwise links back to the comments it came from, and why moving a comment to a different theme is allowed.` },
  { slug: 'forecast-record', title: 'Write down the forecast before you build', sub: 'Teams that never record what they expected cannot learn from what happened.', date: '2026-12-23', mins: 3, md: `Ask a team whether a launch worked and you will usually hear yes. Ask what they expected it to do and the answer gets vague. Memory quietly adjusts the forecast to match the result.

## A forecast takes two minutes

Before work starts, write down four things: the metric, its value today, the value you expect, and the date you will check. Add the effort you think it will take.

Then leave it alone.

## What it gives you

After five or six decisions you can see your own habits. Perhaps you reach about 60% of the improvement you predict. Perhaps everything takes 40% longer. Neither is shameful, and both are useful: next time you can correct for them.

## One warning

A metric that went up after a launch did not necessarily go up because of it. Note what else changed at the same time. If the answer matters a lot, run an experiment.` },
];
export const post = (s: string) => POSTS.find((p) => p.slug === s);
