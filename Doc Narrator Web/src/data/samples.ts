import { makeDoc, parseText } from './parse'
import { db } from './store'
import baked from './sample-audio.json'

const stories = [
  {
    title: 'The Quiet Coast',
    body: `The first thing I heard was the kettle. It was half past five, and the cottage windows were still dark enough to show me my own reflection, a small figure in a borrowed sweater, waiting for water to boil.

By the time I reached the beach, a line of pale light had opened between the sea and the clouds. The tide was on its way out. Each wave left a little more of the shore behind.

I had come to the coast to find some quiet. In the city I slept with a fan running, even in winter, to soften the sound of traffic. Here I had turned it off. For the first few nights I lay awake listening to everything.

Beyond the harbor wall, a green fishing boat was moving slowly toward the lighthouse. I could see a man in a yellow coat lifting something from the deck. A moment later, across the water, came the soft knock of wood against wood.

I sat down on a flat stone and closed my eyes. I could hear the thin whistle of wind in the grass behind me. Somewhere close by, water trickled through a narrow channel in the sand. Farther out, the waves were folding over themselves with the slow, even rhythm of somebody turning pages.

When I opened my eyes again, the boat was gone. The sun had cleared the clouds. A small brown bird was walking along the waterline, keeping exactly one step ahead of the sea.

I stayed until the tea in my flask was cold.`,
  },
  {
    title: 'A Garden After Dark',
    body: `At nine in the evening, the white flowers outside the kitchen window begin to open. The petals unfold so slowly that if I stand and watch, I am sure nothing is happening. When I go inside to wash a plate and come back, everything has changed.

I used to think of the garden as a place that closed at dusk. Then I started bringing a chair outside after dinner. A moth with the wings of a tiny brown bird visited the honeysuckle. A snail crossed the warm brick path. In the hedge, something small and determined was moving leaves.

My neighbor came over one evening with two glasses of lemonade. She had lived next door for eleven years. Neither of us had ever seen the other garden by moonlight.

Now, when the first flower opens, I put out a second chair.`,
  },
  {
    title: 'How to Keep a Field Notebook',
    body: `## Start with a place

Choose somewhere you can return to easily. A bench at the bus stop will do. Write down the time, the weather, and one detail you have never noticed before.

## Make a small map

Draw the edges of your view. Place the nearest tree, the road, and the spot where you are sitting. Leave space for what moves through the scene.

## Return tomorrow

Use a fresh page. Try describing the same place from memory before looking up. What did you forget? What has changed? The difference between those two answers is often the most interesting part of the day.`,
  },
  {
    title: 'Letters from the Observatory',
    body: `Dear Mara,

I finally understand why you packed the red flashlight. At midnight, with the dome open and the mountain dark below us, even the light from a watch seems terribly bright.

We spent the first hour waiting for a band of clouds to move east. Dr. Bell poured coffee into three chipped mugs. We stood on the steps under our coats and watched a little island of lights appear in the valley below.

Then the clouds moved. Through the telescope, the middle star in the handle of the big dipper became two stars, close together and perfectly clear. I remembered how you used to draw them in the margins of your schoolbooks.

I will be home on Friday. Leave the porch light off, and we can look for them together.`,
  },
]
export async function seed() {
  const idb = await db
  if (await idb.get('meta', 'seeded')) return
  const tx = idb.transaction(['docs', 'meta'], 'readwrite')
  if (!(await tx.objectStore('meta').get('seeded'))) {
    for (const [i, s] of stories.entries()) {
      const doc = makeDoc(s.title, i === 2 ? 'Markdown' : 'Text', parseText(s.body, i === 2), {
        id: 'sample-' + i,
        art: i,
        created: Date.now() - i * 1000,
        starter: true,
      })
      const audio = baked[doc.id as keyof typeof baked]
      if (audio) {
        doc.audioVoice = audio.voice
        doc.duration = audio.duration
      }
      await tx.objectStore('docs').put(doc, doc.id)
    }
    await tx.objectStore('meta').put('yes', 'seeded')
  }
  await tx.done
}
