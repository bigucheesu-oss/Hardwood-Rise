# v68: free dribble, then dribble mode

Shine: "when i walk up the ball i cant really like go without driving", and "until someones in like guarding range of you
you can dribble it up but then it becomes like dribble mode" (with a picture: white ring, red patch, name and %).
MyCareer controls only (career games and the park). The tutorials and the classic view keep the old circle.

- **Free dribble** (`hd.free`, `_freeTick` in match.js). With nobody guarding you the circle is the same stick you have off
  the ball: how far you push is how fast you go, any direction, never a drive. Let go and he stands with his dribble alive.
  Running at an open rim from 4.2 m he finishes.
- **Guarded** (`_guarded`): your man (or whoever has picked you up) within 2.3 m, sooner when he's closing fast, or anybody
  within 1.4 m. He stays on you until 3.1 m. A man you've gone past, one lying on the floor, or one only running back on
  defence isn't guarding you.
- **The switch**: he gathers the ball and stops, and the circle becomes the dribble circle. The push that carried you up the
  floor is spent (`hd.gate`). Move the thumb somewhere new and it's read as usual: inside is a move, outside is the drive.
- A drive stays a drive until it ends. Beat the press with the whole floor left (over 11 m) and it goes back to free.
- **On screen**: a white ring round your feet with the ball. Guarded, a red patch on the floor where he is on you (bigger the
  tighter he plays) and your name with what a shot is worth from there right now (`guardView`, the engine's own number).
- Checked by `node tests/controls.js`.
