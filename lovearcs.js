// Hardwood Rise — HR.LoveArcs (v72, Shine: "they should have there own story line... personal events and stuff").
// Every woman on Findr carries two storylines: one from her career and one from her own life. A storyline is three beats,
// some of them texts at a bad hour and some of them dates, and what you say adds up: the ending can go well or badly, and
// it lands on her, on you two, and on Tweeter. Also the big shared chapters (paparazzi, the talk, kids, her parents...)
// told more than one way, nights for couples, and the night two of them walk into the same room.
//
// beat: { x: 't', m: her texts, r: replies } or { x: 'd', v: place, n: title, l: lines, c: choices }
// choice extra: s = points toward the good ending, fx = HR.Days effects, cost, set
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var A = {};

  // ================================================================== careers
  A.masters = { n: 'Her masters', on: { arc: 'star' }, b: [
    { x: 't', m: ['I just found out who owns my songs.', 'It isn\'t me.', 'Nine years. They want to sell all of it to some investment fund.'], r: [
      ['How much would it take to buy them back?', 'bold', ['More than I have. Close to more than YOU have.', 'I\'m going to find out the exact number.'], { s: 1 }],
      ['I\'m so sorry. Do you want company?', 'sweet', ['Yes. Bring fries. I\'m on the floor of the studio.'], { s: 1 }],
      ['Isn\'t that how it always works?', 'cold', ['Wow. Okay. Yeah, I guess that\'s how it always works.']]] },
    { x: 'd', v: 'studio', n: 'Studio B, 1 AM', l: [['nar', 'She has a plan. She\'s recording every song again, from the first album, note for note, so the old ones aren\'t worth anything.'], ['her', 'It\'s forty-one songs. My label will hate me forever. Tell me it isn\'t crazy.', 'm:sad:palm']], c: [
      ['"It\'s crazy. Start with track one."', 'bold', [['do', 'She puts the headphones on. She sings it better at this age than she did at nineteen.', 'sing'], ['nar', 'You hold the lyric sheet until four in the morning.']], { s: 1 }],
      ['Clap in the background. Get a credit', 'funny', [['nar', 'You\'re on the record now. "Additional handclaps." Your mom frames it.', 'laugh']], { s: 1 }],
      ['"Maybe take the deal"', 'humble', [['her', 'I thought you of all people would tell me to shoot it.', 'm:sad:down']], { s: -1 }]] },
    { x: 'd', v: 'studio', n: 'The last song', l: [['nar', 'Forty songs down. The label\'s lawyer is on speakerphone, offering her a lot of money to stop.'], ['her', 'He wants an answer tonight.', 'm:sad:phone']], c: [
      ['Hang up for her', 'bold', [['do', 'You press the red button.'], ['nar', 'The room goes quiet. Then she starts laughing and can\'t stop.', 'laugh']], { s: 1 }],
      ['"Whatever you say next, I\'m here"', 'deep', [['her', 'Tell him no. Tell him no, and tell him I said thank you for the name of the album.', 'm:smirk:cross']], { s: 1 }],
      ['"That\'s a LOT of money though"', 'flashy', [['her', 'It is. It\'s exactly what I\'m worth to them.', 'm:flat:look']], { s: -1 }]] }],
    win: { m: ['IT\'S NUMBER ONE', 'The re-recording. MY version. They\'re MINE, {me}. All forty-one.', 'The last track is about you. Don\'t cry. I cried.'], tw: ['my songs. my name on them. finally. 🎤', '{her} just beat her own label at its own game. Number one in 31 countries 🐐'], fx: { fansP: 0.015 } },
    lose: { m: ['I took the deal.', 'I\'m rich. I feel like I sold my own diary.', 'I don\'t want to talk about it tonight.'], tw: ['Sources: {her} has sold her entire catalog. She has not posted in four days. 💔'] } };

  A.voice = { n: 'Her voice', on: { arc: 'star' }, b: [
    { x: 't', m: ['I couldn\'t hit the note tonight.', 'In front of nineteen thousand people. I just opened my mouth and nothing was there.'], r: [
      ['Where are you? I\'m coming', 'bold', ['Dressing room. I locked it.', 'I\'ll unlock it for you.'], { s: 1 }],
      ['I\'ve airballed a game winner. Same feeling', 'deep', ['What did you do the next day?', 'Wait. Don\'t answer. You went to the gym. Of course you did.'], { s: 1 }],
      ['I\'m sure nobody noticed', 'cold', ['It has six million views.']]] },
    { x: 'd', v: 'hospital', n: 'The doctor\'s office', l: [['nar', 'Her doctor says the word "surgery" and then a lot of other words that neither of you hears.'], ['her', 'Six weeks. No talking. Not one word. What if it\'s different after?', 'm:sad:heart']], c: [
      ['Bring a whiteboard. Learn to be quiet with her', 'sweet', [['nar', 'She writes on it: YOU ARE BAD AT CHARADES. You are. For six weeks you get slightly better.', 'laugh']], { s: 1 }],
      ['"Then we\'ll love the different one"', 'deep', [['do', 'She holds on to you for a very long time.', 'hug']], { s: 1 }],
      ['"Can\'t you do it after the tour?"', 'flashy', [['her', 'That\'s what my manager said. In the exact same voice.', 'm:mad:cross']], { s: -1 }]] },
    { x: 'd', v: 'club', n: 'The tiny room', l: [['nar', 'Eighty seats. No cameras. The first time she\'s sung for people in months. She\'s shaking behind the curtain.'], ['her', 'I can\'t. I can\'t go out there. You go.', 'm:sad:palm']], c: [
      ['Walk out there. Stall for her', 'funny', [['nar', 'You do four minutes of the worst stand-up anyone has ever seen. When you turn around she\'s next to you, holding the mic.', 'laugh'], ['do', 'She sings.', 'sing']], { s: 1 }],
      ['"Look at me. Only me. First verse"', 'deep', [['do', 'She sings the first verse to one person. Then to eighty.', 'sing']], { s: 1 }],
      ['"You\'ll regret it if you don\'t"', 'cold', [['nar', 'She goes out. She gets through it. She doesn\'t look at you.']]]] }],
    win: { m: ['It\'s lower now. My voice.', 'It\'s got gravel in it. The producer cried.', 'I like her. The new me. I think I like her better.'], tw: ['the new voice is here. be nice to her 🤍', 'Critics are calling {her}\'s comeback the best vocal of the year.'], fx: { fansP: 0.01 } },
    lose: { m: ['I canceled the rest of the year.', 'Everybody\'s being so nice about it. I wish somebody had just sat with me.'], tw: ['{her} cancels all remaining dates, citing "health." Fans are heartbroken. 💔'] } };

  A.diss = { n: 'The diss track', on: { job: ['Rapper', 'DJ & producer', 'R&B singer'] }, b: [
    { x: 't', m: ['So King Monarch just dropped a track', 'It\'s about me. The second verse is about YOU.', 'He rhymed your name with "lame." That\'s not even the bad part'], r: [
      ['Okay but how\'s the beat', 'funny', ['It\'s UNFORTUNATELY incredible', 'I hate this. I\'m going to the booth'], { s: 1 }],
      ['Cook him', 'bold', ['Oh I already have eleven pages'], { s: 1 }],
      ['Just ignore it', 'humble', ['You don\'t ignore it. That\'s not how any of this works.']]] },
    { x: 'd', v: 'studio', n: 'The response', l: [['nar', 'She plays you two versions. One is funny. One is cruel, and it uses something his sister told her in private.'], ['her', 'The mean one ends his career. The funny one wins the summer. Which?', 'm:smirk:cross']], c: [
      ['"The funny one. You\'re better than that"', 'deep', [['her', 'Ugh. You\'re right. I hate when you\'re right in my own studio.', 'm:smile:roll']], { s: 1 }],
      ['Get in the booth. Do one ad-lib', 'funny', [['nar', '"SWISH." It\'s the most quoted line on the record.', 'laugh']], { s: 1, fx: { fansP: 0.006 } }],
      ['"End him"', 'bold', [['nar', 'It goes out at midnight. By morning his sister has called her crying.'], ['her', 'I shouldn\'t have done that.', 'm:sad:down']], { s: -1, fx: { haters: 500 } }]] },
    { x: 'd', v: 'club', n: 'Same room', l: [['nar', 'He\'s here. King Monarch. The whole club moves back against the walls.'], ['her', 'Stay behind me. Or next to me. I haven\'t decided.', 'm:mad:look']], c: [
      ['Next to her. Say nothing', 'humble', [['nar', 'He looks at her. He looks up at you. He starts to laugh. "Swish," he says, and holds out his hand.']], { s: 1 }],
      ['"Good beat, man"', 'funny', [['nar', 'He blinks. "...Thank you?" The tension leaves through the roof.', 'laugh']], { s: 1 }],
      ['Step to him', 'bold', [['nar', 'Security gets very busy. So does the internet.'], ['her', 'I had it. I HAD it.', 'm:mad:palm']], { s: -1, fx: { image: -2, haters: 400 } }]] }],
    win: { m: ['We\'re doing a joint tour. Me and Monarch.', 'He wants you to come out for "Swish" every night. I said you\'d think about it.'], tw: ['The beef is over and we somehow got a TOUR out of it 😭🔥', 'SWISH 🗣️ stadiums. summer. tell your friends'], fx: { fansP: 0.015 } },
    lose: { m: ['His fans found my mom\'s house.', 'I started it. I know I started it. I just want it to be quiet.'], tw: ['The {her} and King Monarch beef has officially gone too far. 😬'] } };

  A.role = { n: 'The role of her life', on: { job: ['Movie star', 'TV actress'] }, b: [
    { x: 't', m: ['I got the call.', 'THE call. The director I\'ve wanted to work with since I was fourteen.', 'It shoots in Iceland. For five months.'], r: [
      ['You\'re taking it. I\'ll help you pack', 'bold', ['I was so scared you\'d ask me not to.', 'I would have said no to him. That\'s what scared me.'], { s: 1 }],
      ['Tell me about the part', 'deep', ['She\'s a lighthouse keeper who stops talking. I\'ve read it six times. I cry on page 40 every time.'], { s: 1 }],
      ['Five MONTHS?', 'cold', ['That\'s the first thing you said. Not congratulations.']]] },
    { x: 'd', v: 'phone', n: '5 AM in Reykjavik', l: [['nar', 'She\'s calling from a trailer. There\'s ice in her hair. It\'s real ice.'], ['her', 'He made me do the scene thirty-one times. I don\'t know who I am right now. Say something normal.', 'm:sad:down']], c: [
      ['Describe your entire grocery trip', 'funny', [['nar', 'You talk about the self-checkout for nine minutes. She closes her eyes and smiles.', 'm:fond:chin']], { s: 1 }],
      ['"I bought a ticket. I land Sunday"', 'bold', [['her', 'You have a game Tuesday.', 'm:shock:gasp'], ['me', 'It\'s a big ocean. I\'ll sleep on it.']], { s: 1, cost: 6000, fx: { energy: -8 } }],
      ['"I\'m kind of tired too"', 'cold', [['her', 'Right. No. Go to bed.', 'm:flat:down']]]] },
    { x: 'd', v: 'premiere', n: 'Opening night', l: [['nar', 'The lights come up. Nobody claps. For a second it\'s the worst silence you\'ve ever heard. Then the whole room is on its feet.'], ['her', 'Are they... is that for me?', 'm:moved:gasp']], c: [
      ['Let go of her hand so she can stand alone in it', 'humble', [['nar', 'She stands there by herself, and eleven hundred people look at her. She finds your face first.']], { s: 1 }],
      ['Whistle. Loudly', 'funny', [['nar', 'It\'s on the broadcast. It\'s the best part of the broadcast.', 'laugh']], { s: 1 }],
      ['Pose for the cameras with her', 'flashy', [['nar', 'The headline is about both of you. It was supposed to be about her.']]]] }],
    win: { m: ['BEST ACTRESS.', 'I thanked my mom, the director, the crew, and "the man who told me about the self-checkout."', 'Nobody understood it. I don\'t care.'], tw: ['I\'m holding it. it\'s so heavy. I\'m going to sleep with it 🏆', '{her} WINS Best Actress, and we need to know what "the self-checkout" means.'], fx: { fansP: 0.015 } },
    lose: { m: ['They gave it to someone else.', 'And I spent five months over there wondering if you even noticed I was gone.'], tw: ['{her} leaves the ceremony early and alone. 💔'] } };

  A.cancel = { n: 'Her show gets canceled', on: { job: ['TV actress', 'Talk show host', 'Movie star'] }, b: [
    { x: 't', m: ['They canceled us.', 'I found out from a fan. A FAN. She said "sorry for your loss."'], r: [
      ['Come over. Bring the whole cast', 'sweet', ['There are fourteen of them and they\'re all crying.', 'You\'re going to regret this. We\'re on our way.'], { s: 1 }],
      ['So make your own', 'bold', ['Make my own what', '...', 'Oh. OH. Hold on.'], { s: 1 }],
      ['There will be other shows', 'cold', ['That\'s what they put on the card.']]] },
    { x: 'd', v: 'home', n: 'The script', l: [['nar', 'There are index cards on every wall of your living room. She hasn\'t slept. She\'s writing a movie.'], ['her', 'I need someone to read the bad guy. You\'re the bad guy. Go.', 'm:smile:point']], c: [
      ['Read it completely seriously', 'deep', [['nar', 'You read it like it\'s the fourth quarter. By the last page she\'s crying at her own lines.'], ['her', 'It works. It WORKS.', 'm:moved:heart']], { s: 1 }],
      ['Do an accent', 'funny', [['nar', 'It starts in Texas and ends in Scotland. She keeps it in the script.', 'laugh']], { s: 1 }],
      ['"Is there a part for me?"', 'flashy', [['her', 'There\'s a tree in scene nine.', 'm:flat:look']]]] },
    { x: 'd', v: 'studio', n: 'Out of money', l: [['nar', 'Day 19 of 22. The money\'s gone. Forty people are standing in a parking lot waiting for her to say something.'], ['her', 'I have to send them home.', 'm:sad:down']], c: [
      ['Pay for the last three days ($180K)', 'flashy', [['nar', 'You write it on the hood of a van. She watches you do it and doesn\'t say anything for a long time.'], ['her', 'Executive producer. It goes on the poster. I\'m not asking.', 'm:moved:wipe']], { s: 1, cost: 180000 }],
      ['Order pizza. Tell them why it matters', 'deep', [['nar', 'You\'re not good at speeches. You give one anyway. Thirty-eight of the forty stay for free.']], { s: 1 }],
      ['"It was a good try"', 'humble', [['her', 'Was. Okay.', 'm:sad:down']], { s: -1 }]] }],
    win: { m: ['The festival took it.', 'Standing ovation. Eight minutes. Someone timed it.', 'The old network called. I let it ring.'], tw: ['we made a movie in a parking lot and they stood up for it 🎬🤍', 'The network that canceled {her} is having a very bad week.'], fx: { fansP: 0.012 } },
    lose: { m: ['I put the footage in a box.', 'Maybe one day. Not now. Don\'t ask me about it for a while?'], tw: ['Whatever happened to that movie {her} was making? 🎬'] } };

  A.special = { n: 'The special is about you', on: { job: ['Stand-up comedian', 'Talk show host'] }, b: [
    { x: 't', m: ['Hypothetically', 'How would you feel about being eleven minutes of my new hour'], r: [
      ['Only eleven?', 'funny', ['It was twenty. My editor has mercy. I don\'t'], { s: 1 }],
      ['Is it true, at least?', 'deep', ['Every word. That\'s the problem.'], { s: 1 }],
      ['Leave me out of it', 'cold', ['Noted. I\'ll call you "Steve."']]] },
    { x: 'd', v: 'club', n: 'The small room', l: [['nar', 'You\'re in the back row with a hat on. She does eight minutes about how you say "I\'m fine." Everybody is crying laughing.'], ['nar', 'Then she does a bit about the night you cried. The room goes "aww." You feel your ears get hot.'], ['her', 'Well? Say something.', 'm:sad:leanin']], c: [
      ['"Keep it. It\'s the best one"', 'humble', [['her', 'It\'s the only one I was scared to show you.', 'm:moved:down']], { s: 1 }],
      ['"I don\'t say it like that." (You say it like that)', 'funny', [['her', 'I\'m going to need you to say that again into this microphone.', 'laugh']], { s: 1 }],
      ['"That was private"', 'bold', [['her', 'You\'re right. It\'s out. It\'s gone.', 'm:sad:down'], ['nar', 'You were right, and it still feels bad.']]]] },
    { x: 'd', v: 'gala', n: 'Taping night', l: [['nar', 'Three thousand people and six cameras. In the wings, she grabs your collar.'], ['her', 'I have two endings. One\'s a joke. One\'s the truth. If you hate the truth, I\'ll do the joke.', 'm:sad:heart']], c: [
      ['"Don\'t tell me which. Just go"', 'bold', [['nar', 'She does the truth. She looks up at the balcony and says, "I spent my life making sure nobody could laugh at me first. Then I met somebody I didn\'t have to beat to it."', 'm:moved:heart']], { s: 1 }],
      ['"The truth. Always the truth"', 'deep', [['nar', 'Nobody laughs at the ending. They just stand up.']], { s: 1 }],
      ['"Do the joke. It\'s safer"', 'humble', [['nar', 'It gets a huge laugh. She looks a little sad inside of it.']]]] }],
    win: { m: ['It\'s the most watched special of the year.', 'People keep coming up to me on the street and saying "I\'m fine" in your voice.', 'I\'ve created a monster. The monster is you.'], tw: ['new hour out now. sorry @{mh} 🎤', '"I\'m fine" is now the most used sound on the internet. Thank you {her}.'], fx: { fansP: 0.02 } },
    lose: { m: ['The reviews say it\'s "polished."', 'That\'s the worst thing anybody\'s ever said about me.'], tw: ['{her}\'s new special: polished, safe, and a little cold. Two and a half stars.'] } };

  A.stolen = { n: 'They stole her designs', on: { arc: 'runway' }, b: [
    { x: 't', m: ['Look at this window. LOOK at it.', 'That\'s my coat. That\'s my coat, with my sleeve, in a store that has four thousand stores.'], r: [
      ['Send me every sketch with a date on it', 'bold', ['I have boxes of them. Boxes.', 'You\'re kind of terrifying when you\'re on my side.'], { s: 1 }],
      ['I\'m so sorry. I know how long that took', 'sweet', ['Seven months. That sleeve took seven months.'], { s: 1 }],
      ['Isn\'t that sort of a compliment?', 'funny', ['No.', 'It is not a compliment. It\'s theft with a gift receipt.']]] },
    { x: 'd', v: 'gallery', n: 'The meeting', l: [['nar', 'Their lawyer offers her a small check and a big piece of paper that says she can never talk about it.'], ['her', 'If I sign, I can make rent on the studio for a year.', 'm:sad:down']], c: [
      ['"I\'ll cover the studio. Don\'t sign"', 'flashy', [['her', 'It\'s a loan. Say it\'s a loan.'], ['me', 'It\'s a loan.'], ['do', 'She tears the paper in half.']], { s: 1, cost: 60000 }],
      ['"What would you tell a kid with a sketchbook?"', 'deep', [['nar', 'She\'s quiet for a long time. Then she caps the pen.']], { s: 1 }],
      ['"Take it. Live to fight later"', 'humble', [['her', 'Everybody says later.', 'm:flat:look']], { s: -1 }]] },
    { x: 'd', v: 'runway', n: 'The show', l: [['nar', 'She\'s showing the original coat, live, with the first sketch projected forty feet high behind it. One model just called in sick.'], ['her', 'You\'re six-something. You\'ve got shoulders. Don\'t say no.', 'm:smile:point']], c: [
      ['Walk the runway in the coat', 'bold', [['nar', 'You walk like you\'re coming out of the tunnel. The room loses its mind.']], { s: 1, fx: { fansP: 0.01 } }],
      ['"I will fall. On camera. For you"', 'funny', [['nar', 'You do fall. You get up and finish. It\'s the clip everyone shares.', 'laugh']], { s: 1, fx: { fansP: 0.008 } }],
      ['"I don\'t do skirts or coats"', 'cold', [['nar', 'She puts it on a mannequin. It isn\'t the same.']]]] }],
    win: { m: ['They settled. And they APOLOGIZED. In print.', 'I bought the building the studio\'s in.', 'I\'m making you one of the coats. Stand still next time I hug you, I\'m measuring.'], tw: ['the sleeve is mine. it was always mine 🧵', '{her} just made a four-thousand-store chain say sorry. Legend behavior.'], fx: { fansP: 0.01 } },
    lose: { m: ['I closed the studio this morning.', 'I kept the sketch. I don\'t want to look at it yet.'], tw: ['{her} has quietly closed her studio. 💔'] } };

  A.agency = { n: 'What the agency wants', on: { job: ['Supermodel', 'Influencer', 'Beauty mogul'] }, b: [
    { x: 't', m: ['My agency sent me "notes" today.', 'On my body. In a spreadsheet. With a deadline.'], r: [
      ['Fire them', 'bold', ['I\'ve been with them since I was sixteen. They\'re the only thing I know.', 'I read "fire them" four times, though.'], { s: 1 }],
      ['You\'re not a draft. You don\'t need notes', 'sweet', ['...I\'m going to write that on my mirror.'], { s: 1 }],
      ['What did the notes say?', 'cold', ['Does it matter?']]] },
    { x: 'd', v: 'kitchen', n: 'Midnight pasta', l: [['nar', 'She hasn\'t eaten a real dinner in front of you in two weeks. Tonight she\'s standing in front of the open fridge, not moving.'], ['her', 'I\'m hungry. That\'s it. That\'s the whole confession. I\'m so hungry, {me}.', 'm:sad:heart']], c: [
      ['Put the water on. Don\'t say a word', 'humble', [['nar', 'You make too much. She has three bowls. She tells you about being sixteen in a city where she didn\'t speak the language.']], { s: 1 }],
      ['"I\'ve got a team of people paid to make me eat. Borrow them"', 'funny', [['her', 'Do they do dessert?', 'm:laugh:wipe'], ['me', 'It\'s mostly chicken. We\'ll fire them too.']], { s: 1 }],
      ['"You look great, though"', 'flashy', [['her', 'That\'s the problem. Everyone says that when I\'m starving.', 'm:sad:down']], { s: -1 }]] },
    { x: 'd', v: 'runway', n: 'The walk-off', l: [['nar', 'Backstage, someone holds up a dress two sizes too small and tells her to "make it happen." Ninety seconds to go.'], ['her', 'I could just do it. One more time.', 'm:sad:down']], c: [
      ['Hand her your jacket', 'bold', [['nar', 'She walks the runway in your team jacket and her own jeans. The photographers stand up.'], ['her', 'I quit. I quit in the BEST lighting.', 'm:laugh:wave']], { s: 1, fx: { fansP: 0.01 } }],
      ['"Whatever you do out there, I\'m in the front row"', 'deep', [['nar', 'She walks out barefoot, in the robe, eating an apple. She\'s never looked so tall.']], { s: 1 }],
      ['"It\'s only ninety seconds"', 'cold', [['nar', 'She makes it happen. She doesn\'t talk in the car.']], { s: -1 }]] }],
    win: { m: ['I started my own agency.', 'First rule in the contract: nobody gets notes. Second rule: lunch is mandatory.', 'We signed forty girls on day one.'], tw: ['new agency. no notes. lunch is mandatory 🍝', '{her} walked off the runway and changed the whole industry in one night.'], fx: { fansP: 0.012, image: 1 } },
    lose: { m: ['I\'m going to Milan for the season. They want me there early.', 'I\'ll be fine. I\'m always fine. I\'ll send you a picture.'], tw: ['Fans are worried about {her} after her latest photos. 🤍'] } };

  A.clip = { n: 'The old clip', on: { arc: 'social' }, b: [
    { x: 't', m: ['Don\'t go online.', 'Actually you\'ve already seen it. Everyone\'s seen it. I was seventeen, {me}.'], r: [
      ['I haven\'t looked. Tell me yourself', 'deep', ['...Nobody\'s asked me to tell it. They all just sent me the link.', 'I said something cruel about a girl in my class. She didn\'t deserve it. That\'s all of it.'], { s: 1 }],
      ['Phone in a drawer. I\'m on my way', 'bold', ['It\'s in the freezer. Hurry.'], { s: 1 }],
      ['How bad is this for me?', 'cold', ['Oh.', 'Okay. Wow. For you.']]] },
    { x: 'd', v: 'home', n: 'The apology', l: [['nar', 'Her team wrote her an apology. It says "if anyone was offended." She reads it to you and puts it down.'], ['her', 'That isn\'t sorry. That\'s a press release wearing a sad sweater.', 'm:flat:look']], c: [
      ['"Then call the girl. Not the internet"', 'deep', [['nar', 'It takes two days to find the number. The call lasts an hour. You wait on the stairs.'], ['her', 'She has a baby. She was so nice to me. I wish she hadn\'t been so nice.', 'cry']], { s: 1 }],
      ['Delete it. Help her write a real one', 'humble', [['nar', 'It\'s four sentences long. None of them have the word "if."']], { s: 1 }],
      ['"Just post it. People forget"', 'cold', [['nar', 'People do not forget.']], { s: -1 }]] },
    { x: 'd', v: 'cafe', n: 'In public again', l: [['nar', 'First time out in weeks. Two tables over, someone\'s holding a phone up, filming her drink coffee.'], ['her', 'I want to go home.', 'm:sad:down']], c: [
      ['Stay. Order pie', 'bold', [['nar', 'You stay an hour. By the end she\'s forgotten the phone is there.'], ['her', 'It\'s really good pie.', 'm:smile:eat']], { s: 1 }],
      ['Wave at the phone with a giant spoon', 'funny', [['nar', 'It\'s the top clip that night. The comments are, for once, nice.', 'laugh']], { s: 1 }],
      ['Go yell at the guy', 'bold', [['nar', 'Now there are two clips.']], { s: -1, fx: { haters: 300 } }]] }],
    win: { m: ['She posted a picture of us. The girl from school. We had lunch.', 'Caption was "people grow up."', 'I\'ve been staring at it all day.'], tw: ['people grow up. thank you for lunch 🤍', '{her} did something nobody online ever does: she actually apologized.'], fx: { fansP: 0.008 } },
    lose: { m: ['Lost the brand. Lost the deal. Lost half the comments section, which honestly is a relief.', 'I just don\'t know who I am if nobody\'s looking.'], tw: ['Three brands have now dropped {her}. 😬'] } };

  A.logoff = { n: 'Logging off', on: { job: ['Influencer', 'Streamer', 'Beauty mogul'] }, b: [
    { x: 't', m: ['I was live for eleven hours today.', 'I forgot to eat. Four hundred thousand people watched me forget to eat.'], r: [
      ['Turn everything off. I\'m bringing soup', 'sweet', ['If I turn it off they\'ll leave.', '...Bring the soup.'], { s: 1 }],
      ['What would you do if nobody was watching?', 'deep', ['I used to paint. Little birds. I was terrible.', 'I haven\'t thought about the birds in years.'], { s: 1 }],
      ['Eleven hours? The numbers must be crazy', 'flashy', ['They are. The numbers are great. I\'m not.']]] },
    { x: 'd', v: 'beach', n: 'No signal', l: [['nar', 'There\'s no service out here. She checks her phone every forty seconds anyway, like a tongue going to a missing tooth.'], ['her', 'What if something\'s happening?', 'm:sad:phone']], c: [
      ['"Something is. Look up"', 'deep', [['nar', 'Six pelicans go by in a perfect line. She doesn\'t film it.'], ['her', 'Oh.', 'm:moved:heart']], { s: 1 }],
      ['Bury both phones in the sand. Draw a map', 'funny', [['nar', 'You lose the map. It takes until sunset to find them. She laughs the entire time.', 'laugh']], { s: 1 }],
      ['Hold yours up to find a bar', 'cold', [['nar', 'You both stand on a rock with your arms up. It\'s not romantic.']], { s: -1 }]] },
    { x: 'd', v: 'home', n: 'The last stream', l: [['nar', 'The camera light is on. Nine hundred thousand people. She\'s about to tell them she\'s stopping for a while.'], ['her', 'My hands won\'t stop.', 'm:sad:heart']], c: [
      ['Sit just out of frame and hold her hand', 'sweet', [['do', 'Nobody ever finds out whose hand it is. Everybody knows whose hand it is.', 'hand']], { s: 1 }],
      ['Hold up a drawing of a terrible bird', 'funny', [['nar', 'She breaks. She laughs. She tells them the truth, laughing.', 'laugh']], { s: 1 }],
      ['Join the stream', 'flashy', [['nar', 'The chat goes crazy for you. She never gets to say it.']], { s: -1 }]] }],
    win: { m: ['Day 30. I painted a bird today that looks like a bird.', 'I\'m going to do one hour a week. ONE. And I\'m going to eat first.', 'It\'s yours, the bird. Check your locker.'], tw: ['one hour a week. the rest is mine. (here\'s a bird) 🐦', 'People are really happy for {her} and it\'s weirdly the nicest thing online this month.'], fx: { fansP: 0.006 } },
    lose: { m: ['I went back on. I lasted four days.', 'I don\'t know how to stop. I don\'t think you noticed I was trying.'], tw: ['{her} is back online after a four-day break. She looks tired. 😕'] } };

  A.comeback = { n: 'The comeback', on: { arc: 'athlete' }, b: [
    { x: 't', m: ['I heard it pop.', 'You know what that means. You\'re the only person I can text who knows exactly what that means.'], r: [
      ['Which hospital', 'bold', ['The big one. Room 6. Please don\'t bring flowers. Bring you.'], { s: 1 }],
      ['I\'m so sorry. I\'m right here', 'sweet', ['I haven\'t cried yet. I think I\'m about to.'], { s: 1 }],
      ['Maybe it\'s not that bad', 'humble', ['It\'s that bad.']]] },
    { x: 'd', v: 'court', n: 'Rehab, week nine', l: [['nar', 'She\'s supposed to do ten more. She did six and sat down. The trainer has the good sense to go get water.'], ['her', 'What if I come back and I\'m just... okay?', 'm:sad:down']], c: [
      ['Do the last four with her', 'humble', [['nar', 'You match her, rep for rep. On the ninth one she starts talking trash. On the tenth, you both fall over.', 'laugh']], { s: 1 }],
      ['"Then I\'ll love somebody who\'s okay"', 'sweet', [['her', 'That\'s disgusting.', 'm:moved:wipe'], ['nar', 'She does eleven.']], { s: 1 }],
      ['"I\'d have pushed through it"', 'flashy', [['her', 'You should go.', 'm:mad:cross']], { s: -1 }]] },
    { x: 'd', v: 'track', n: 'First day back', l: [['nar', 'Empty stadium, seven in the morning. She\'s got the brace off. She\'s holding it like she doesn\'t know where to put it.'], ['her', 'Don\'t say anything inspiring.', 'm:calm:look']], c: [
      ['"You left your keys in the car"', 'funny', [['nar', 'She laughs, and she\'s still laughing when she takes off running.', 'laugh'], ['nar', 'She\'s fast. Oh, she\'s still so fast.']], { s: 1 }],
      ['Say nothing. Hold the brace', 'deep', [['nar', 'She hands it to you. She goes. When she comes back around, she isn\'t limping, and neither of you can talk.', 'cry']], { s: 1 }],
      ['Film it for your page', 'flashy', [['her', 'Put it down. Please. This one\'s mine.', 'm:flat:palm']]]] }],
    win: { m: ['PERSONAL BEST.', 'NINE MONTHS AFTER SURGERY. PERSONAL. BEST.', 'I kissed the brace. I\'m going to kiss you. In that order.'], tw: ['they said a year. I said watch 🥇', '{her} is BACK. Greatest comeback in years. Somebody check on us.'], fx: { fansP: 0.01 } },
    lose: { m: ['I announced it this morning. I\'m done.', 'I don\'t know what I am now. Could you just come over and not ask?'], tw: ['After a long recovery, {her} announces her retirement. Thank you for everything 🤍'] } };

  A.rival = { n: 'The rival', on: { arc: 'athlete' }, b: [
    { x: 't', m: ['She beat me again.', 'Four times in a row. She waved. She WAVED at me, {me}.'], r: [
      ['Send me the film', 'bold', ['It\'s 1 AM', 'Sending it'], { s: 1 }],
      ['How big was the wave', 'funny', ['Small. Friendly. I\'ve never been so angry'], { s: 1 }],
      ['Second place is still great', 'humble', ['Say that again and I\'ll second-place you']]] },
    { x: 'd', v: 'court', n: 'What the film says', l: [['nar', 'You\'ve watched it eleven times together. You both see it at the same moment: she\'s better when she\'s having fun. She stopped having fun two years ago.'], ['her', 'I don\'t remember how I used to do it. I just used to play.', 'm:sad:down']], c: [
      ['Play a stupid game. No score', 'funny', [['nar', 'It involves a trash can, one shoe and no rules. She plays until midnight. She\'s a kid again.', 'laugh']], { s: 1 }],
      ['Ask about the first time she ever won', 'deep', [['her', 'I was eight. My prize was an orange. A single orange. I kept the peel.', 'm:fond:heart']], { s: 1 }],
      ['More film. More reps', 'bold', [['nar', 'She works harder. It isn\'t the problem.']]]] },
    { x: 'd', v: 'track', n: 'Match day', l: [['nar', 'You\'ve got a pass for the tunnel. She\'s bouncing on her toes. The rival walks past and waves.'], ['her', 'Say one thing. Quick.', 'm:smirk:look']], c: [
      ['Hand her an orange', 'sweet', [['nar', 'She stares at it. She starts to laugh. She walks out there laughing, holding an orange.', 'laugh']], { s: 1 }],
      ['"Wave back"', 'funny', [['nar', 'She waves back. Both arms. The rival misses a step.', 'laugh']], { s: 1 }],
      ['"Don\'t lose"', 'cold', [['nar', 'Her shoulders go up to her ears.']], { s: -1 }]] }],
    win: { m: ['I WON', 'She hugged me after. She said "where have you BEEN." I think we\'re friends now??', 'I ate the orange on the podium'], tw: ['🍊🥇', '{her} finally does it, and nobody can explain the orange.'], fx: { fansP: 0.01 } },
    lose: { m: ['Five in a row.', 'I heard your voice in my head the whole time. It wasn\'t helping.'], tw: ['Another final, another second place for {her}. 💔'] } };

  A.critic = { n: 'The critic', on: { job: ['Celebrity chef'] }, b: [
    { x: 't', m: ['He\'s coming.', 'The critic. THE one. The man who made my old boss quit cooking and move to a farm.', 'He\'s coming Thursday or Friday or he already came.'], r: [
      ['I\'ll stake out the door. What does he look like', 'funny', ['Nobody KNOWS. That\'s the horror of it.'], { s: 1 }],
      ['Cook the thing you\'d cook for your family', 'deep', ['The rice? I can\'t serve him my mother\'s RICE.', '...Can I?'], { s: 1 }],
      ['It\'s just food', 'cold', ['I\'m going to pretend that was autocorrect.']]] },
    { x: 'd', v: 'kitchen', n: 'Two cooks short', l: [['nar', 'It\'s seven o\'clock on a Friday and two line cooks just quit. The dining room\'s full. She throws you an apron. It fits like a bib.'], ['her', 'Can you plate?', 'm:sad:point'], ['me', 'I can palm a watermelon.']], c: [
      ['Plate. Slowly. Perfectly', 'humble', [['nar', 'Two hundred and six plates. You burn four fingers. You don\'t send out an ugly one all night.']], { s: 1 }],
      ['Go work the room so nobody notices the wait', 'funny', [['nar', 'You take 90 photos and sing "Happy Birthday" to a man whose birthday it isn\'t.', 'laugh']], { s: 1 }],
      ['"Can\'t you just close?"', 'cold', [['her', 'Get out of my kitchen.', 'm:mad:point']], { s: -1 }]] },
    { x: 'd', v: 'kitchen', n: 'The review', l: [['nar', 'It\'s up. She can\'t read it. She\'s sitting on an upside-down bucket in the walk-in, wearing two coats.'], ['her', 'You read it. Just tell me with your face.', 'm:sad:heart']], c: [
      ['Read it out loud, all of it', 'deep', [['nar', '"The rice," you read, "made me call my mother." You can\'t get through the next line. Neither can she.', 'cry']], { s: 1 }],
      ['Make the worst face you\'ve got. Then grin', 'funny', [['nar', 'She hits you with a bag of parsley. Then she screams. Then she hits you again.', 'laugh']], { s: 1 }],
      ['"Who cares what he thinks"', 'bold', [['her', 'I do. I care. I\'ve cared for fifteen years.', 'm:flat:look']]]] }],
    win: { m: ['TWO STARS.', 'My mother flew in. She tasted the rice and said "needs salt."', 'I\'ve never been happier in my life.'], tw: ['two stars. mom says it needs salt 🌟🌟', '{her}\'s restaurant now has a nine-month waitlist. We\'re number 4,112.'], fx: { fansP: 0.006 } },
    lose: { m: ['"Competent."', 'That\'s the word he used. I\'ve been staring at it for two hours.'], tw: ['Ouch. The review of {her}\'s restaurant is in, and it\'s one word: "competent."'] } };

  A.book = { n: 'The book is about you', on: { job: ['Bestselling novelist'] }, b: [
    { x: 't', m: ['I have to confess something.', 'There\'s a basketball player in chapter four.', 'He\'s tall and he says "I\'m good" when he isn\'t.'], r: [
      ['Does he get the girl?', 'bold', ['I haven\'t decided. He\'d better behave.'], { s: 1 }],
      ['Can I read it?', 'humble', ['Not yet. I\'m scared you\'ll see how closely I look at you.'], { s: 1 }],
      ['What\'s my cut', 'funny', ['Ten percent of nothing. Congratulations.']]] },
    { x: 'd', v: 'cafe', n: 'Page 212', l: [['nar', 'She\'s stuck. There\'s one page left to write, and the player has to say the true thing to the woman. She\'s had the cursor blinking for a week.'], ['her', 'What would you say? If you only got to say one thing to her.', 'm:calm:chin']], c: [
      ['Tell her the true thing', 'deep', [['me', 'That I\'ve been loud my whole life so nobody would notice how quiet it is. And with her it isn\'t.'], ['nar', 'She types for eleven seconds. Then she closes the laptop and just looks at you.', 'm:moved:heart']], { s: 1 }],
      ['"\'You\'re blocking the TV\'"', 'funny', [['nar', 'She laughs so hard she has an idea. She writes until the place closes.', 'laugh']], { s: 1 }],
      ['"He should win the title instead"', 'flashy', [['her', 'It\'s not that kind of book.', 'm:flat:look']]]] },
    { x: 'd', v: 'gallery', n: 'The reading', l: [['nar', 'Two hundred folding chairs. She reads chapter four out loud. Every single person turns around, slowly, to look at the seven-foot man in the last row.']], c: [
      ['Wave', 'funny', [['nar', 'You get a bigger line than she does at the signing table. You sign them "I\'m good."', 'laugh']], { s: 1 }],
      ['Ask a question from the back', 'sweet', [['me', 'Does she know? The woman in the book. Does she know how he feels?'], ['her', 'She\'s starting to.', 'm:fond:heart'], ['nar', 'A woman in the third row gasps out loud.']], { s: 1 }],
      ['Slip out the side door', 'humble', [['nar', 'She looks up at the end and your chair is empty.']], { s: -1 }]] }],
    win: { m: ['Number one. Fourteen weeks.', 'They want a sequel. I told them I\'m still doing the research.', 'The dedication says "for the last row." That\'s you. You knew that.'], tw: ['for the last row. 📖', 'Everybody is trying to figure out who the player in {her}\'s new book is. (We know. We all know.)'], fx: { fansP: 0.012 } },
    lose: { m: ['I cut chapter four.', 'It\'s a cleaner book. Everyone says so. I miss him, though.'], tw: ['{her}\'s new novel: elegant, precise, and missing a heart.'] } };

  A.lastdance = { n: 'Her last dance', on: { job: ['Prima ballerina'] }, b: [
    { x: 't', m: ['The company is replacing me in the spring.', 'She\'s nineteen. She\'s wonderful. I taught her.'], r: [
      ['Then make this season the one they talk about', 'bold', ['Yes. That. I\'ve been trying to find that sentence all day.'], { s: 1 }],
      ['I think about that every year too', 'deep', ['Of course you do. I forgot. Your knees and my knees could start a club.'], { s: 1 }],
      ['You could do anything else', 'humble', ['I don\'t want anything else. That\'s the whole trouble.']]] },
    { x: 'd', v: 'studio', n: 'The empty studio', l: [['nar', 'She\'s teaching the new girl the solo. Her solo. The girl does it perfectly, and she claps, and then goes into the hallway.'], ['her', 'It\'s hers now. I just watched it leave my body.', 'cry']], c: [
      ['Ask her to teach you too', 'funny', [['nar', 'You try the first eight counts. The new girl has to leave the room. {her} is laughing and crying at the same time.', 'laugh']], { s: 1 }],
      ['"You\'re the reason she can do it"', 'deep', [['do', 'She leans her whole weight on you. It isn\'t very much weight.', 'hug']], { s: 1 }],
      ['"She\'s really good"', 'cold', [['her', 'Yes.', 'm:flat:look']]]] },
    { x: 'd', v: 'gala', n: 'Closing night', l: [['nar', 'Last performance. She\'s in the wings with tape on every toe. The orchestra\'s already tuning.'], ['her', 'I\'ve done this eight hundred times and I can\'t remember how it starts.', 'm:sad:heart']], c: [
      ['"It starts with you breathing in"', 'deep', [['nar', 'She breathes in. She goes. For eleven minutes no one in that building moves, not even the ushers.', 'cry']], { s: 1 }],
      ['Fill the first four rows with her old students', 'sweet', [['nar', 'She sees them when the lights come up. Sixty of them, from six years old to thirty. Every one is standing.', 'cry']], { s: 1 }],
      ['Text her "good luck" from your seat', 'cold', [['nar', 'She reads it after.']]]] }],
    win: { m: ['They asked me to run the school.', 'All of it. Two hundred little girls who can\'t tell left from right.', 'I thought it was the end. I\'m so glad you made me stay for the bow.'], tw: ['last bow. first day. 🩰', 'A 14-minute standing ovation for {her} on closing night. Fourteen minutes.'], fx: { fansP: 0.008 } },
    lose: { m: ['I left before the curtain call.', 'I didn\'t want to see it get smaller. I\'m at the train station. I just wanted to hear your voice.'], tw: ['{her} skips her own final curtain call. 💔'] } };

  A.buyout = { n: 'The buyout', on: { job: ['Tech founder', 'Beauty mogul'] }, b: [
    { x: 't', m: ['Someone offered to buy the company today.', 'The number has nine zeros, and I threw up in a very expensive plant.'], r: [
      ['What do you want? Not the board. You', 'deep', ['Nobody in a six-hour meeting asked me that.'], { s: 1 }],
      ['RIP the plant', 'funny', ['He was a good plant. He didn\'t deserve that.'], { s: 1 }],
      ['TAKE IT', 'flashy', ['Everyone says that. Everyone says it in capital letters.']]] },
    { x: 'd', v: 'rooftop', n: 'The night before', l: [['nar', 'If she sells, they fire her first hundred people on Monday. She knows all their names. She knows their kids\' names.'], ['her', 'I could never work again. I could buy an island. I keep thinking about Doris in payroll.', 'm:sad:sip']], c: [
      ['"Tell me about Doris"', 'deep', [['nar', 'You hear about Doris for forty minutes. By the end she knows what she\'s going to do.'], ['her', 'I can\'t sell Doris.', 'm:moved:heart']], { s: 1 }],
      ['Draw the pros and cons on a napkin', 'humble', [['nar', 'The con side is just the word DORIS, underlined three times.', 'laugh']], { s: 1 }],
      ['"Doris will be fine"', 'cold', [['her', 'Will she.', 'm:flat:look']], { s: -1 }]] },
    { x: 'd', v: 'gala', n: 'The announcement', l: [['nar', 'Cameras, a stage, a giant fake check. The buyer\'s already smiling. She has two speeches in her purse.'], ['her', 'If I do this I might lose everything by summer.', 'm:sad:heart']], c: [
      ['"Then you\'ll do it with me next to you"', 'sweet', [['nar', 'She walks up there and says "No, thank you." Then: "Doris, we\'re having a very busy Monday."']], { s: 1 }],
      ['"I\'ve seen you take a last shot. Take it"', 'bold', [['nar', 'She takes it. The buyer\'s smile falls right off his face.']], { s: 1 }],
      ['"Nobody turns down nine zeros"', 'flashy', [['nar', 'She takes the check. It\'s bigger than she is.']], { s: -1 }]] }],
    win: { m: ['We just had our best quarter ever.', 'Doris bought a boat. DORIS. A BOAT.', 'I bought a new plant and named it after you.'], tw: ['said no to nine zeros. ask me how Doris is doing 🚤', '{her} turned down the biggest offer of the year, and now she\'s worth twice as much.'], fx: { fansP: 0.006 } },
    lose: { m: ['It\'s done. I\'m on the island.', 'It\'s very quiet. I don\'t think I like islands.'], tw: ['{her} sells. One hundred employees let go on Monday. 😕'] } };

  // ================================================================== her own life
  A.brother = { n: 'Her little brother', per: 1, b: [
    { x: 't', m: ['My little brother got arrested.', 'He\'s nineteen. He\'s an idiot. He\'s my favorite person on earth. I don\'t know who else to tell.'], r: [
      ['Where is he? I\'ll drive', 'bold', ['You\'d do that? It\'s two hours away.', 'I\'m putting my shoes on.'], { s: 1 }],
      ['Is he safe?', 'sweet', ['Yes. Scared. Trying to sound like he isn\'t.', 'Thank you for asking that first.'], { s: 1 }],
      ['What did he do?', 'cold', ['Does that change something?']]] },
    { x: 'd', v: 'drive', n: 'The drive home', l: [['nar', 'He\'s in the back seat with his hood up. He hasn\'t said a word in forty miles. She keeps looking at him in the mirror.'], ['nar', 'He knows exactly who you are. That makes it worse.']], c: [
      ['Tell him about the dumbest thing you did at nineteen', 'humble', [['nar', 'It\'s very dumb. It involves a golf cart. Around mile sixty, he laughs.'], ['her', 'I haven\'t heard that in a year.', 'm:moved:wipe']], { s: 1 }],
      ['Pull over for burgers. Ask him to order', 'sweet', [['nar', 'He eats three. By the third, he\'s telling you what really happened.']], { s: 1 }],
      ['Give him a speech', 'bold', [['nar', 'He puts his headphones on during the second sentence.']]]] },
    { x: 'd', v: 'court', n: 'Six in the morning', l: [['nar', 'He needs something to get up for. She asked if he could rebound for you. He\'s forty minutes late.'], ['her', 'He\'s not coming. I knew it. I\'m sorry.', 'm:sad:down']], c: [
      ['Keep shooting. Wait', 'humble', [['nar', 'He walks in at 6:52 with wet hair and two coffees. He doesn\'t say sorry. He just grabs the ball.']], { s: 1 }],
      ['Go pick him up yourself', 'bold', [['nar', 'You honk until every light on the block is on. He comes out laughing.', 'laugh']], { s: 1 }],
      ['"I tried"', 'cold', [['nar', 'You leave at 6:45. He gets there at 6:52.']], { s: -1 }]] }],
    win: { m: ['He got into school.', 'Coaching. He wants to be a COACH, {me}.', 'He wrote his essay about 6 AM. He didn\'t tell me. I found it on the printer.'], tw: ['proudest sister alive tonight 🤍'] },
    lose: { m: ['He\'s staying with an uncle for a while.', 'I thought maybe you\'d be the one who got through to him. That wasn\'t fair of me.'], tw: [] } };

  A.dad = { n: 'Her father', per: 1, b: [
    { x: 't', m: ['My dad called.', 'I haven\'t heard his voice in eleven years. He said he saw me in a magazine.'], r: [
      ['How did it feel?', 'deep', ['Like hearing a song I used to know all the words to.', 'I hung up. Then I called back. Then I hung up.'], { s: 1 }],
      ['You don\'t owe him anything', 'bold', ['I know. That\'s what makes it so hard. It\'s my choice.'], { s: 1 }],
      ['He probably wants money', 'cold', ['I thought that too. I just wanted one more day before somebody said it.']]] },
    { x: 'd', v: 'cafe', n: 'Table for three', l: [['nar', 'He\'s smaller than you expected. He\'s wearing a tie he clearly bought this morning. He stands up when she walks in and knocks over the sugar.'], ['nar', 'Nobody knows how to start. They both look at you.']], c: [
      ['Pick up the sugar. Ask what she was like at six', 'humble', [['nar', 'He lights up. "She used to charge admission to the bathtub." She laughs before she can stop it.', 'laugh']], { s: 1 }],
      ['Excuse yourself. Sit where she can see you', 'deep', [['nar', 'You drink three coffees at the counter. She looks over twice. You nod both times.']], { s: 1 }],
      ['Ask him where he\'s been', 'bold', [['nar', 'It\'s a fair question. It\'s just not yours.'], ['her', 'I wanted to ask that.', 'm:flat:down']]]] },
    { x: 'd', v: 'cafe', n: 'The hospital cafeteria', l: [['nar', 'He\'s sick. That\'s why he called. He didn\'t say so. She found out from a nurse.'], ['her', 'I just got him back. I\'ve had him for a MONTH.', 'cry']], c: [
      ['Pull up a second chair', 'sweet', [['nar', 'You\'re there nine nights. He teaches you gin rummy. He cheats. On the last good night he says, "You\'ll do."']], { s: 1 }],
      ['"A month\'s not nothing. Go in there"', 'deep', [['nar', 'She goes in. You hear them laughing through the door.']], { s: 1 }],
      ['"I\'ve got practice in the morning"', 'cold', [['her', 'Go. It\'s fine. Go.', 'm:flat:look']], { s: -2 }]] }],
    win: { m: ['He left me a box. It\'s every article about me. Going back to a school play.', 'There\'s one about you in there too. He wrote "good hands" on it.'], tw: ['goodnight dad. thank you for calling back 🤍'] },
    lose: { m: ['He\'s gone.', 'I kept looking at the door. I wasn\'t looking for him.'], tw: [] } };

  A.daughter = { n: 'She has a daughter', per: 1, mom: 1, b: [
    { x: 't', m: ['There\'s something that isn\'t on my profile.', 'I have a daughter. She\'s five. Her name is Poppy.', 'I don\'t tell people until I\'m sure. I\'m not sure. I\'m just tired of not telling you.'], r: [
      ['Poppy is a great name. What does she like?', 'sweet', ['Frogs. Only frogs. It\'s been a year of frogs.', 'You asked what she likes. You didn\'t ask who the dad is. Thank you.'], { s: 1 }],
      ['Thank you for trusting me with that', 'deep', ['I\'ve typed it nine times this month.'], { s: 1 }],
      ['Oh. I need a second', 'cold', ['Take it. That\'s honest, at least.']]] },
    { x: 'd', v: 'museum', n: 'Poppy', l: [['nar', 'She\'s very small, and she\'s wearing rain boots on a sunny day. She looks up. And up. And up.'], ['nar', '"Are you a giant?"'], ['her', 'Poppy.', 'm:shy:palm']], c: [
      ['"Yes. But a vegetarian one"', 'funny', [['nar', 'She thinks about it. "You can come to the frogs," she says. You\'ve never been so honored.', 'laugh']], { s: 1 }],
      ['Sit down on the floor so you\'re the same size', 'humble', [['nar', 'She puts a plastic frog in your hand and closes your fingers around it. "He\'s shy," she whispers.']], { s: 1 }],
      ['Shake her hand like an adult', 'cold', [['nar', 'She hides behind her mother\'s leg for an hour.']]]] },
    { x: 'd', v: 'home', n: 'The school play', l: [['nar', 'Poppy is Tree Number Two. It\'s at four o\'clock. You\'ve got a shoot at three-thirty that pays very well.'], ['her', 'You don\'t have to. She asked, but I told her you\'re busy.', 'm:calm:down']], c: [
      ['Cancel the shoot', 'sweet', [['nar', 'You sit in a chair made for a kindergartner. Tree Number Two sees you, breaks character, and waves with a branch.', 'laugh']], { s: 1, fx: { cash: -40000 } }],
      ['Go to both. Arrive in full makeup', 'funny', [['nar', 'You\'re covered in fake sweat. Poppy tells everyone you ran there. You did, sort of.', 'laugh']], { s: 1, fx: { energy: -5 } }],
      ['"Tell her next time"', 'cold', [['her', 'She\'s going to be a tree one time, {me}.', 'm:sad:down']], { s: -2 }]] }],
    win: { m: ['Poppy drew our family.', 'There\'s me, her, nine frogs, and a very long man whose head doesn\'t fit on the page.', 'She asked if you\'re ours. I said I\'d check.'], tw: ['frogs: 9. giants: 1. 🐸'] },
    lose: { m: ['She stopped asking when you\'re coming.', 'I can get over things. I can\'t let her learn to.'], tw: [] } };

  A.fiance = { n: 'The man she almost married', per: 1, b: [
    { x: 't', m: ['I should tell you this before someone else does.', 'I was engaged. Two years ago. I left eleven days before the wedding.', 'He\'s in town.'], r: [
      ['What made you leave?', 'deep', ['He never asked me a question. Not one. In four years.', 'You just did it in five words.'], { s: 1 }],
      ['Do you want to see him?', 'humble', ['No. Maybe. I want to give him his grandmother\'s ring back. It\'s been in my sock drawer.'], { s: 1 }],
      ['Do I need to be worried?', 'cold', ['I told you so you wouldn\'t be.']]] },
    { x: 'd', v: 'sushi', n: 'He walks in', l: [['nar', 'Of all the restaurants. He\'s handsome, and he\'s with his parents, and his mother still hugs her like a daughter.'], ['her', 'Oh God. Oh God, he\'s coming over.', 'm:shock:palm']], c: [
      ['Stand up. Shake his hand. Be kind', 'humble', [['nar', 'He says, "Take care of her." You say, "She does that herself." His mother smiles.']], { s: 1 }],
      ['Take her hand under the table', 'sweet', [['do', 'She holds on like it\'s a railing.', 'hand'], ['nar', 'By the time he\'s gone she\'s breathing again.']], { s: 1 }],
      ['Kiss her right in front of him', 'bold', [['nar', 'It works. It\'s also a little mean, and she knows it.'], ['her', 'That was for him. Not for me.', 'm:flat:look']], { s: -1 }]] },
    { x: 'd', v: 'drive', n: 'The ring', l: [['nar', 'You\'re parked outside his hotel. The little box is on the dashboard.'], ['her', 'If I go in there and I\'m gone a while, will you think I\'m not coming back?', 'm:sad:look']], c: [
      ['"I\'ll be right here"', 'deep', [['nar', 'It\'s forty minutes. When she gets back in the car she looks ten pounds lighter.'], ['do', 'She kisses you.', 'kiss'], ['her', 'You didn\'t text. You just waited.']], { s: 1 }],
      ['"Take your time. I\'ve got a sandwich"', 'funny', [['nar', 'She laughs all the way to the door. When she comes back you\'ve saved her half.', 'laugh']], { s: 1 }],
      ['"I\'m coming in with you"', 'bold', [['her', 'You don\'t trust me.', 'm:sad:cross']], { s: -1 }]] }],
    win: { m: ['I threw out the dress today. I\'d kept it.', 'I felt nothing. Then I felt hungry. Then I thought about you.', 'I think that\'s what being over it is.'], tw: ['let it go. ordered noodles. 🍜'] },
    lose: { m: ['We talked for three hours. Him and me.', 'He asked me a question. He actually asked me one. I don\'t know what to do with that.'], tw: ['👀 {her} seen leaving a downtown hotel... and it wasn\'t with {me}.'] } };

  A.nana = { n: 'Her grandmother', per: 1, b: [
    { x: 't', m: ['My grandmother wants to talk to you.', 'She\'s eighty-eight. She has a list. I\'m so sorry.'], r: [
      ['Put her on', 'bold', ['She said "he sounds tall."', 'She\'s smiling, {me}. She doesn\'t smile at anybody.'], { s: 1 }],
      ['Should I be scared?', 'funny', ['She outlived three husbands. Yes.'], { s: 1 }],
      ['Maybe another time', 'cold', ['She\'s eighty-eight. But okay.']]] },
    { x: 'd', v: 'family', n: 'Sunday at Nana\'s', l: [['nar', 'The house smells like butter and old books. Nana looks you over, pokes you in the ribs, and hands you a photo album the size of a mattress.'], ['nar', 'She\'s told you the same story twice now. The second time, {her} looks at the floor.']], c: [
      ['Listen like it\'s the first time', 'sweet', [['nar', 'You laugh in all the same places. {her} watches you do it.', 'm:moved:heart']], { s: 1 }],
      ['Ask Nana to dance', 'bold', [['do', 'She leads. She\'s very strong.'], ['nar', 'She calls you by her husband\'s name once. You don\'t correct her.', 'cry']], { s: 1 }],
      ['"You told us that one already"', 'cold', [['nar', 'Nana goes quiet. So does the room.']], { s: -2 }]] },
    { x: 'd', v: 'home', n: 'The recipe', l: [['nar', 'Nana\'s forgetting. The recipe for the Sunday cake was only ever in her head. {her} has flour in her hair and four failed cakes on the counter.'], ['her', 'I can\'t get it right. I can\'t get it right, and I can\'t ask her.', 'cry']], c: [
      ['Call Nana. Put on her favorite record first', 'deep', [['nar', 'The song starts, and so does she. "Two eggs. Then a third one when nobody\'s looking." {her} writes it on her arm.', 'laugh']], { s: 1 }],
      ['Eat all four. Take notes', 'funny', [['nar', '"This one tastes like a candle." You eat it anyway. Number five is close. Number six is it.', 'laugh']], { s: 1 }],
      ['Buy one from a bakery', 'flashy', [['her', 'It\'s beautiful. Thank you.', 'm:flat:look'], ['nar', 'Nobody eats it.']], { s: -1 }]] }],
    win: { m: ['She had a good day today. A really good day.', 'She asked "where\'s the tall one." She remembered you.', 'She said to tell you: a third egg.'], tw: ['Nana\'s cake. a third egg when nobody\'s looking 🎂'] },
    lose: { m: ['She\'s moving into the place on the hill.', 'I\'m packing her kitchen by myself. It\'s fine.'], tw: [] } };

  A.twin = { n: 'Her twin sister', per: 1, b: [
    { x: 't', m: ['I need to warn you. My sister\'s visiting.', 'My TWIN sister. We look exactly alike. She thinks it\'s funny to pretend to be me.'], r: [
      ['How will I know it\'s you?', 'sweet', ['I bite my thumbnail when I\'m happy. She doesn\'t know I do it.', 'I didn\'t know I did it, until you told me.'], { s: 1 }],
      ['There are TWO of you?', 'funny', ['One of us is much worse, and I\'ll let you find out who.'], { s: 1 }],
      ['Is she single?', 'cold', ['Ha. Ha ha. No.']]] },
    { x: 'd', v: 'rooftop', n: 'Something\'s off', l: [['nar', 'She\'s wearing the right dress. She has the right laugh. She orders a drink she hates.'], ['her', 'What? Why are you looking at me like that?', 'm:smirk:chin']], c: [
      ['"Hi. You must be the sister"', 'bold', [['nar', 'She stares. Then she turns and yells at a plant: "OKAY, HE\'S GOOD." The plant stands up. It\'s {her}.', 'laugh']], { s: 1 }],
      ['Play along. Propose. Loudly', 'funny', [['nar', 'You get down on one knee and the plant screams.', 'laugh']], { s: 1 }],
      ['Say nothing. Kiss her hello', 'flashy', [['nar', 'You get slapped by one woman and then, two seconds later, by an identical one.'], ['her', 'You couldn\'t TELL?', 'm:mad:point']], { s: -2 }]] },
    { x: 'd', v: 'cafe', n: 'The real reason she came', l: [['nar', 'The sister\'s broke and she\'s too proud to say so. They\'re not speaking. You\'re sitting between two identical women who are not speaking.'], ['her', 'Tell my sister she could have just asked me.', 'm:mad:cross']], c: [
      ['"She says she missed you"', 'sweet', [['nar', 'Neither of them said that. They both start crying at exactly the same second.', 'cry']], { s: 1 }],
      ['Translate, but make it worse', 'funny', [['nar', '"She says your bangs were a mistake." "They WERE," says the sister. And that does it. They\'re laughing.', 'laugh']], { s: 1 }],
      ['Slide the sister a check', 'flashy', [['nar', 'She slides it back. Now nobody at the table is speaking to you.']], { s: -1 }]] }],
    win: { m: ['She got a job. In your city. She\'s staying.', 'Now we can both be late to things.', 'She says you\'re "acceptable." She cried when she said it.'], tw: ['she\'s back. double trouble 👯‍♀️'] },
    lose: { m: ['She left without saying goodbye.', 'It\'s like somebody turned off half of me.'], tw: [] } };

  A.list = { n: 'The list', per: 1, b: [
    { x: 't', m: ['I found a list I wrote when I was twelve.', '"Things To Do Before I\'m Old." There are nine. I\'ve done two.'], r: [
      ['Read me number one', 'deep', ['"Swim in the ocean at night."', 'I\'m afraid of the ocean, {me}. Twelve-year-old me was so brave.'], { s: 1 }],
      ['What are you doing this weekend', 'bold', ['Oh no. Oh no, you\'re serious.'], { s: 1 }],
      ['Kids write weird stuff', 'cold', ['Yeah. I guess they do.']]] },
    { x: 'd', v: 'beach', n: 'Number one', l: [['nar', 'It\'s midnight and the water is black. She\'s in up to her ankles, holding your arm with both hands.'], ['her', 'There are things in there. With faces.', 'm:sad:leanin']], c: [
      ['"I\'ll go first. I\'m more food"', 'funny', [['nar', 'She laughs, and forgets, and suddenly she\'s in up to her neck, and the water lights up blue around her hands.', 'laugh']], { s: 1 }],
      ['"We go on your count. Or never. Both are fine"', 'humble', [['her', 'One,', 'm:sad:look'], ['nar', 'she says, and runs in without the other two.', 'splash']], { s: 1 }],
      ['Pick her up and throw her in', 'bold', [['nar', 'She\'s furious for eleven minutes.']], { s: -1 }]] },
    { x: 'd', v: 'fair', n: 'Number nine', l: [['nar', 'Eight down. She won\'t show you the last one. At the top of the Ferris wheel she finally hands you the paper.'], ['nar', 'In purple crayon: "Fall in love and say it FIRST."'], ['her', 'I\'ve never said it first. To anybody.', 'm:shy:heart']], c: [
      ['Wait. Let her say it', 'deep', [['nar', 'The wheel goes around once more. It\'s very quiet up there.'], ['her', 'I love you. There. Oh my God. I love you.', 'm:moved:wipe'], ['do', 'You kiss her.', 'kiss']], { s: 1 }],
      ['Hand her a purple crayon', 'sweet', [['nar', 'You had it in your pocket all night. She crosses it off, and then she says it.', 'cry']], { s: 1 }],
      ['Say it before she can', 'flashy', [['me', 'I love you.'], ['her', 'You STOLE it!', 'm:mad:point'], ['nar', 'She\'s laughing. Mostly.']]]] }],
    win: { m: ['I made a new list. "Things To Do Before We\'re Old."', 'It has the word WE in it. I just wanted to point that out.', 'Number one is breakfast. Come over.'], tw: ['9/9. she\'d be so proud of us 🖍️'] },
    lose: { m: ['I put the list back in the box.', 'Seven out of nine. That\'s okay. That\'s a lot, for a kid like me.'], tw: [] } };

  // ================================================================== the chapters every couple goes through, told more than one way
  var C = {};
  // second date: the world finds out
  C.paps = [
    { v: null, n: 'Someone tipped them off', l: [['nar', 'It\'s a great night. Then you see them through the glass: photographers. A lot of them.', 'paps']], c: [
      ['Take her hand. Give them the shot', 'bold', [['do', 'You walk out hand in hand. The flashes go off like a storm.', 'hand']], { set: { pub: 1 } }],
      ['Go out through the kitchen', 'humble', [['nar', 'A dishwasher gives you a thumbs up and a dinner roll.']]],
      ['"It\'s your face too. You decide"', 'sweet', 'PUB']] },
    { v: null, n: 'The girl at the next table', l: [['nar', 'The girl at the next table has been "texting" with her phone pointed straight at you for ten minutes.'], ['her', 'We\'re going to be on the internet before dessert, aren\'t we?', 'm:smirk:look']], c: [
      ['Lean in. Give her a good one', 'bold', [['do', 'You kiss her cheek. Next table, somebody drops a fork.', 'kiss']], { set: { pub: 1 } }],
      ['Put up a menu wall', 'funny', [['nar', 'Four menus and a bread basket. It becomes a fort. You finish dinner inside it.', 'laugh']]],
      ['Ask the girl, nicely, to delete it', 'humble', [['nar', 'She turns purple and shows you the empty folder. You take a real photo with her.']]]] },
    { v: null, n: 'The valet sold you out', l: [['nar', 'The valet\'s taking a very long time with your car. By the time it comes around, there are nine cameras on the sidewalk.', 'paps']], c: [
      ['Open her door like it\'s the red carpet', 'flashy', [['nar', 'She waves. You bow. It\'s the picture everybody uses.']], { set: { pub: 1 }, fx: { fansP: 0.004 } }],
      ['Throw your jacket over both of you and run', 'funny', [['nar', 'You run into a mailbox. She\'s laughing too hard to run.', 'laugh']]],
      ['Send her out first. Wait ten minutes', 'cold', [['nar', 'It\'s practical. It doesn\'t feel great to watch.']]]] }];
  // the talk
  C.ask = [
    { l: [['nar', '{her} gets quiet halfway through.'], ['her', 'So what are we doing? Like, actually.', 'm:calm:chin']] },
    { l: [['nar', 'The night\'s nearly over. Neither of you is reaching for a coat.'], ['her', 'Someone asked me today if you\'re my boyfriend. I changed the subject for four minutes.', 'm:shy:tuck']] },
    { l: [['nar', 'She\'s been picking the label off her glass for ten minutes.'], ['her', 'I\'m going to ask you something, and I need you not to be charming about it.', 'm:calm:down']] }];
  C.kids = [
    { v: 'kitchen', n: 'The kids talk', l: [['nar', 'She\'s been scrolling through photos of her friend\'s new baby. She puts the phone down.'], ['her', 'Can I ask you something big?', 'm:calm:chin']] },
    { v: 'cafe', n: 'The baby at the next table', l: [['nar', 'There\'s a baby at the next table, and it\'s staring at you. You make a face. It\'s delighted. She\'s watching the whole thing.'], ['her', 'Huh.', 'm:calm:chin'], ['her', 'Do you think about that? Ever?']] },
    { v: 'home', n: 'The spare room', l: [['nar', 'She\'s standing in the doorway of your spare room. The one with the exercise bike and nothing else.'], ['her', 'What\'s this room for? In your head. In, like, five years.', 'm:calm:look']] }];
  C.family = [
    { v: 'family', n: 'Meet her parents', l: [['nar', '{her} brings you home to {from}. Her dad\'s short and doesn\'t care about basketball. Her mom has questions.']] },
    { v: 'family', n: 'Sunday with the aunties', l: [['nar', 'You were told it was a small lunch in {from}. There are thirty-one people here. They\'ve all been shown a picture of you.'], ['her', 'I\'m sorry. I\'m so sorry. The one in green bites.', 'm:shy:palm']] },
    { v: 'family', n: 'Her dad\'s garage', l: [['nar', 'Back in {from}. Her father says "Come look at something" and takes you out to the garage. There\'s nothing to look at. He closes the door.']] }];
  C.trip = { paris: [['nar', 'A private flight, dinner by the river, the tower lighting up at midnight.'], ['her', 'I could get used to this. To you.', 'm:fond:chin']], beach: [['nar', 'Two days by the ocean. No phones. Well, fewer phones.'], ['her', 'I don\'t want to go back to my place on Monday.', 'm:fond:tuck']] };

  // a rumor about HER, once you're together. The pic went out before she could call you
  C.drama = [
    { n: 'The rumor', l: [['nar', 'StarWatch Live posted photos of {her} at dinner with {man}. Everyone you\'ve ever met has sent you the link.'], ['her', 'I know you saw it.', 'm:sad:cross']], t: 'It was a work dinner. His label wants something from mine. That\'s all it was.' },
    { n: 'The interview', l: [['nar', '{man} was on a podcast this morning. They asked him about {her}. He smiled for a really long time.'], ['her', 'We went out twice. Before you. He talks like it was a movie.', 'm:mad:cross']], t: 'It was two bad dinners. He talked about his cars. Thank you for not making me list them.' }];

  // the night she proposes nothing, it's just the two of you being a couple (girlfriend and up)
  var LIFE = [
    { k: 'carpet', v: 'premiere', n: 'Her plus-one', l: [['nar', 'It\'s her night. Every camera is on her. A reporter looks at you and says, "And you are?"']], c: [
      ['"I\'m with her"', 'humble', [['nar', 'It becomes the caption on everything. She buys you a hat that says it.', 'laugh']], { fx: { fansP: 0.005 } }],
      ['"I\'m the coat rack"', 'funny', [['nar', 'You stand very still with your arms out. She hangs her purse on you.', 'laugh']]],
      ['Give them your stats', 'flashy', [['her', 'Babe.', 'm:flat:roll']]]] },
    { k: 'sick', v: 'home', n: 'Sick day', l: [['nar', 'She\'s got a fever, a mountain of tissues and a stadium full of opinions about how you make tea.'], ['her', 'Don\'t look at me. I\'m a swamp.', 'm:sad:palm']], c: [
      ['Get in the swamp', 'sweet', [['do', 'You get under the blanket. You\'ll be sick by Thursday. Worth it.', 'lean']], { fx: { energy: -5 } }],
      ['Call the team doctor', 'flashy', [['nar', 'A man who treats torn ligaments for a living tells her to drink water.', 'laugh']]],
      ['Read to her until she falls asleep', 'deep', [['nar', 'It\'s the back of a cereal box. You do the voices. She\'s out by "riboflavin."']]]] },
    { k: 'closet', v: 'home', n: 'The closet war', move: 1, l: [['nar', 'You have sixty pairs of sneakers. She has moved them. All of them. Into the bathtub.'], ['her', 'We have ONE closet and I have a career.', 'm:mad:cross']], c: [
      ['Give her the whole closet', 'sweet', [['her', 'The WHOLE closet?', 'm:shock:gasp'], ['nar', 'You now live out of a hallway. You\'ve never been happier.']]],
      ['Settle it. Paper scissors rock, best of five', 'funny', [['nar', 'It goes to nine. There\'s a photo finish. The tub stays.', 'laugh']]],
      ['"Those are limited editions"', 'flashy', [['her', 'So am I.', 'm:flat:look']]]] },
    { k: 'double', v: 'bowling', n: 'Double date', l: [['nar', 'Your teammate and his wife. She and {her} have been whispering since the second frame. They keep looking at you two and laughing.']], c: [
      ['Demand to know what\'s funny', 'funny', [['nar', '"You bowl exactly how you drive," says {her}. You don\'t know what that means. It\'s bad.', 'laugh']]],
      ['Buy matching shirts for all four of you', 'sweet', [['nar', 'They say SPARE ME. You win the league you accidentally joined.', 'laugh']]],
      ['Talk about work with your teammate all night', 'cold', [['nar', 'The two of them leave together. In your car.']]]] },
    { k: 'fight', v: 'drive', n: 'The stupid fight', l: [['nar', 'You\'re both in a parked car, not talking, over something so small that neither of you can remember how it began.'], ['her', 'I\'m still mad.', 'm:mad:cross'], ['her', 'I just can\'t remember what about.', 'm:flat:look']], c: [
      ['"Same. Tacos?"', 'funny', [['her', '...Tacos.', 'laugh']]],
      ['"I\'d rather be mad with you than fine alone"', 'deep', [['do', 'She climbs over the armrest and hugs you around the neck.', 'hug']]],
      ['"I remember. You were wrong"', 'cold', [['nar', 'It\'s a long drive.']]]] },
    { k: 'kidfan', v: 'cafe', n: 'The letter', l: [['nar', 'A little girl comes up to the table. Not for you. She hands {her} a letter in purple marker and runs.'], ['nar', '{her} reads it. Then she hands it to you, because she can\'t.', 'cry']], c: [
      ['Run after her. Bring the family back', 'bold', [['nar', 'They end up at your table for two hours. The girl falls asleep on {her}\'s shoulder.']]],
      ['"Keep it. For the bad days"', 'deep', [['nar', 'She keeps it in her wallet. You see it there, years later.']]],
      ['Order another coffee', 'cold', [['nar', 'She folds it up herself.']]]] },
    { k: 'mvpnight', v: 'rooftop', n: 'What if it stops', l: [['her', 'Do you ever think about when it ends? The games. The songs or the shows or whatever. When nobody claps anymore.', 'm:calm:chin']], c: [
      ['"I\'ll clap. In the kitchen. Every morning"', 'sweet', [['nar', 'The next morning you do. She burns the toast laughing.', 'laugh']]],
      ['"Every day. I\'m less scared with you here"', 'deep', [['do', 'She puts her head on your shoulder.', 'lean']]],
      ['"I\'m never going to stop"', 'flashy', [['her', 'Everybody stops, {me}.', 'm:calm:down']]]] }];

  // two of them, one room. {her} is the one you're with, {other} is the one who just walked in
  var RUNIN = [
    { v: 'rooftop', n: 'Table for three', l: [['nar', 'You see the dress first. Then the face. {other} is standing at your table.'], ['two', 'Oh. So this is your "early practice."', 'm:mad:cross'], ['her', 'Who is this?', 'm:shock:look']], c: [
      ['Tell them both the truth', 'deep', [['me', 'I\'ve been seeing you both. I should have said it before tonight.'], ['nar', 'It\'s the longest silence of your life.']], { run: 'truth' }],
      ['Go after {other}', 'bold', [['do', 'You stand up. {her} watches you pick.'], ['her', 'Okay. That\'s an answer.', 'm:sad:look']], { run: 'other' }],
      ['Stay with {her}', 'sweet', [['two', 'Wow. Okay. Enjoy the appetizer.', 'm:mad:look'], ['nar', 'She takes your drink, finishes it, and leaves.']], { run: 'her' }],
      ['"This is my cousin"', 'cold', [['her', 'She\'s wearing your chain.', 'm:flat:look'], ['two', 'He gave me that chain on a Tuesday.', 'm:mad:point']], { run: 'lie' }]] },
    { v: 'club', n: 'They already know each other', l: [['nar', 'You come back from the bar and {her} is talking to someone. They\'re laughing. It\'s {other}.'], ['two', 'We were just comparing texts. You use the same joke, by the way. Word for word.', 'm:smirk:phone'], ['her', 'It was a good joke the first time.', 'm:mad:cross']], c: [
      ['"You\'re both right. I\'m sorry"', 'humble', [['nar', 'They look at each other. They look at you. You feel about four feet tall.']], { run: 'truth' }],
      ['Ask {her} to talk outside', 'sweet', [['two', 'Go on. I\'ll keep your seat cold.', 'm:smirk:look']], { run: 'her' }],
      ['Ask {other} to talk outside', 'bold', [['her', 'Don\'t come back in, then.', 'm:mad:look']], { run: 'other' }],
      ['Hide in the bathroom', 'funny', [['nar', 'When you come out they\'ve gone. Together. They split a cab.']], { run: 'lie' }]] }];

  // a birthday, a quiz: did you listen?
  var FACTS = {
    flower: ['peonies', 'sunflowers', 'white roses', 'tulips', 'orchids', 'daisies', 'lilacs', 'marigolds', 'dahlias', 'gardenias'],
    food: ['dumplings', 'hot wings', 'mango with chili', 'lasagna', 'fried plantains', 'spicy ramen', 'grilled cheese', 'oxtail', 'pad thai', 'tamales', 'crab legs', 'pancakes for dinner'],
    drink: ['iced matcha', 'black coffee', 'ginger ale', 'hot chocolate', 'an espresso martini', 'peach tea', 'coconut water', 'root beer'],
    pet: [['cat', 'Mister Business'], ['bulldog', 'Princess'], ['parrot', 'Kevin'], ['rabbit', 'Biscuit'], ['cat', 'Tax Return'], ['greyhound', 'Turbo'], ['tortoise', 'Speedy'], ['poodle', 'Champagne'], ['hedgehog', 'Meatball'], ['rescue mutt', 'Gerald']],
    fear: ['birds', 'elevators', 'clowns', 'the deep end', 'thunder', 'mannequins', 'moths', 'being forgotten', 'flying', 'escalators'],
    dream: ['a house with a blue door', 'a tiny bookstore', 'a year on a sailboat', 'a farm with one very spoiled horse', 'learning the cello', 'a cooking show nobody watches', 'opening a school', 'seeing the northern lights', 'a garden she doesn\'t kill', 'writing one perfect song']
  };
  // how she tells you: one per fact
  var TELL = {
    flower: ['Random fact. My favorite flowers are {x}. Do with that what you will.', 'Someone sent me the wrong flowers today. It\'s {x} or nothing.'],
    food: ['If I ever go missing, check wherever they sell {x}.', 'It\'s midnight and all I can think about is {x}.'],
    drink: ['My order is {x}. That\'s the whole text. That\'s a test for later.', 'I judge people by their drink order. Mine\'s {x}.'],
    pet: ['Meet {x}. My {y}. {x} runs this house and will be judging you.', '{x} just threw up on a gift from a famous person. (My {y}. Good taste.)'],
    fear: ['Don\'t laugh. I\'m scared of {x}. Actually scared.', 'Had to leave a building today because of {x}. We don\'t talk about it.'],
    dream: ['When all this is over I just want {x}. Is that silly?', 'I had the dream again. The one about {x}.']
  };
  var QUIZ = { flower: 'Okay, quick. What are my favorite flowers?', food: 'Pop quiz. What do I eat when I\'m sad?', drink: 'Order for me. Let\'s see if you\'ve been listening.', pet: 'What\'s my pet\'s name? Careful.', fear: 'What am I afraid of? I told you once.', dream: 'If I quit all of this tomorrow, what would I want?' };

  // she's away for work: the date is a phone propped up against something
  var PHONE = [
    { n: 'Dinner over video', l: [['nar', 'You\'ve both ordered the same thing in two different cities. Hers came first. Yours is still "arriving."'], ['her', 'I\'m starting without you. I\'m sorry. It\'s hot.', 'm:smile:eat']], c: [
      ['Narrate her dinner like a game', 'funny', [['nar', '"She goes to the fork. She LIKES the fork." She has to put it down, she\'s laughing so hard.', 'laugh']]],
      ['"Show me the view"', 'sweet', [['nar', 'She walks you to the window. It\'s just a parking lot. You both decide it\'s beautiful.']]],
      ['Check the score on another screen', 'cold', [['her', 'Your eyes are moving.', 'm:flat:look']]]] },
    { n: 'Bad signal', l: [['nar', 'She\'s frozen. She\'s been frozen for a full minute with one eye closed.'], ['her', '...ello? Can you... I said I MISS YOU.', 'm:laugh:wave']], c: [
      ['Screenshot the face', 'funny', [['nar', 'It\'s your contact photo for her now. She\'s threatened legal action.', 'laugh']]],
      ['"Say that last part again"', 'sweet', [['her', 'I miss you. I miss you, you giant idiot.', 'm:fond:heart']]],
      ['"Let\'s just talk tomorrow"', 'cold', [['nar', 'The screen goes dark before she can answer.']]]] },
    { n: 'Falling asleep', l: [['nar', 'It\'s three in the morning where she is. She\'s in the hotel bed with the phone on the pillow where your head should be.'], ['her', 'Don\'t hang up. Just talk. It doesn\'t matter what about.', 'm:closed']], c: [
      ['Talk until she\'s asleep', 'deep', [['nar', 'You tell her about the first gym you ever played in. She\'s asleep before you get to the hoop. You stay on.']]],
      ['Read her the league rule book', 'funny', [['nar', '"Section four. Travelling." She smiles with her eyes shut. She\'s gone by section six.']]],
      ['"I\'ve got shootaround"', 'cold', [['her', 'Mm. Okay. Night.', 'm:sad']]]] }];
  // you messed up and she still came
  var SORRY = [
    ['"I messed up. There\'s no excuse"', 'humble', [['nar', 'She looks at you for a long time, waiting for the "but." It doesn\'t come.'], ['her', 'Okay. Thank you for not adding anything to that.', 'm:sad:down']], { sorry: 9 }],
    ['Bring out the flowers', 'sweet', [['do', 'You had them behind your back the whole time.', 'flowers'], ['her', 'That\'s not fair. I practiced being mad.', 'm:smile:roll']], { sorry: 7, flowers: 1 }],
    ['"Traffic was insane"', 'cold', [['her', 'For the whole night?', 'm:mad:cross']], { sorry: -6 }]];
  var BDAY = [['nar', 'It\'s her birthday. She said "don\'t do anything." You\'ve learned what that means.'], ['her', 'You remembered.', 'm:moved:gasp']];

  // gifts you can send. fact: the one that matches lands much harder
  var GIFTS = [
    { k: 'flowers', n: 'Her favorite flowers', em: '💐', p: 200, fact: 'flower', d: 4 },
    { k: 'food', n: 'Late-night delivery', em: '🥡', p: 90, fact: 'food', d: 3 },
    { k: 'jersey', n: 'Your game-worn jersey', em: '🎽', p: 0, d: 5, once: 1 },
    { k: 'chain', n: 'A necklace', em: '📿', p: 8500, d: 7, tag: 'flashy' },
    { k: 'bag', n: 'The bag she liked', em: '👜', p: 24000, d: 9, tag: 'flashy' },
    { k: 'letter', n: 'A handwritten letter', em: '✉️', p: 0, d: 5, tag: 'deep', cd: 6 }];

  HR.LoveArcs = { A: A, KEYS: Object.keys(A), C: C, LIFE: LIFE, RUNIN: RUNIN, FACTS: FACTS, TELL: TELL, QUIZ: QUIZ, PHONE: PHONE, SORRY: SORRY, BDAY: BDAY, GIFTS: GIFTS };
})();
