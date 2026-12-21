import { Lesson } from '../lib/lesson-types';

// Module 0: Computer and programming fundamentals — the beginner entry (lessons f01–f13).
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 0, status: 'ready' });

export const module0: Lesson[] = [
  L({
    id: 'f01', title: 'What a computer does',
    summary: 'A computer is a machine that follows instructions to take in, change, store and show information.',
    prerequisites: [],
    intro: [
      'A **computer** is a machine that follows **instructions** to work with **information**. It takes information in, changes it, keeps it, and shows it back to you. Laptops, phones, game consoles and even washing machines contain computers. Everything else on this site builds on this one idea.',
      'Think of a cook following a recipe. The recipe is the list of instructions, the ingredients are the information, and the meal is the result. The comparison stops working in one place: a cook can taste the soup and decide to add salt. A computer never decides anything on its own. It only does exactly what its instructions say, very fast.',
      '**Basic:** you tap a calculator app and type 2 + 3. The phone takes in your taps, follows its instructions for adding, and shows 5.',
      '**Practical:** a student named Asha opens a text editor and types her name. The computer takes in each key press, keeps the letters, and shows them on the screen. She saves the file, and tomorrow she opens it again and her name is still there. We will follow Asha through the whole course.',
      '**Progressive:** Asha’s phone shows a reminder at 7:00. Nobody pressed anything at 7:00. Earlier, she gave the phone the information (the time and the text), and the phone kept it. Its instructions say: check the clock, and when it matches, show the reminder.',
    ],
    terms: [
      { term: 'Computer', meaning: 'A machine that follows instructions to take in, change, store and show information.' },
      { term: 'Instructions', meaning: 'Exact steps that tell a computer what to do, one at a time.' },
      { term: 'Information', meaning: 'Anything a computer works with: letters, numbers, pictures, sounds.' },
    ],
    internals: [
      'Inside the computer, all information is kept as numbers. Your name, a photo and a song are all stored as long lists of numbers. Later lessons show how.',
      'A computer follows billions of simple instructions every second. Each one is tiny, such as "add these two numbers" or "copy this number there". Big jobs like showing a web page are made of many tiny steps.',
      'A computer does not understand what your name means. It only keeps the numbers for the letters and shows them back when told to.',
    ],
    experiments: [
      'Pick up your phone. List three things it did for you today, such as showing a message or playing a song.',
      'For one of those, say what information went in and what came out. For example, for a photo: light went in through the camera, and a picture came out on the screen.',
      'Find a machine at home that contains a computer but does not look like one, such as a microwave or a washing machine. What instructions does it follow when you press a button?',
    ],
    debug: {
      brief: 'Find the mistake. A friend says: "My phone decided to wake me up at 7:00 because it knew I had school."',
      hint: 'Where did the time 7:00 come from in the first place?',
      rootCause: 'The phone did not decide or know anything. Someone set an alarm, and the phone kept that time. Its instructions say to compare the clock with the alarm time and ring when they match.',
      fix: 'Say it like this: "I set an alarm for 7:00, and the phone followed its instructions to ring at that time."',
    },
    quiz: [
      { q: 'Which of these is a task your phone performs as a computer?', options: ['Showing a text message someone sent you', 'Being plugged into a charger', 'Being made of glass and metal', 'Having a size that fits in a pocket'], answer: 0, explain: 'Showing a message means taking in information, keeping it and showing it, by following instructions. Being plugged in, made of glass or pocket-sized are not tasks the computer carries out with information.' },
      { q: 'What does a computer need in order to do anything at all?', options: ['Instructions to follow', 'A screen', 'An internet connection', 'A keyboard'], answer: 0, explain: 'Every action comes from instructions. Many computers, such as the one inside a microwave, have no screen, no keyboard and no internet.' },
      { q: 'Asha types her name and it appears on the screen. Which sentence is true?', options: ['The computer followed instructions to take in each key and show the letter', 'The computer understood that it was her name', 'The screen typed the name on its own', 'The name was written straight onto the glass'], answer: 0, explain: 'The computer took in each key press and followed instructions to show it. It has no idea what a name is; it only keeps and shows the letters.' },
    ],
    practical: { task: 'Fill the gap with one word: a computer follows ______ to take in, change, store and show information.', accept: ['instructions', 'instruction'], hint: 'A recipe is a list of these.', explain: 'A computer only does what its instructions say. That is the one rule behind every lesson that follows.' },
  }),

  L({
    id: 'f02', title: 'Input, processing and output',
    summary: 'Every job a computer does has three parts: information comes in, it is changed, and a result goes out.',
    prerequisites: ['f01'],
    intro: [
      '**Input** is information going into the computer. **Processing** is the computer changing or working on that information by following instructions. **Output** is the result coming back out to you. Almost every job a computer does fits this pattern, so it gives you a simple way to understand any program.',
      'Think of a juice machine. Fruit goes in (input), the blades squeeze it (processing), and juice comes out (output). The comparison stops working here: the fruit is used up, but a computer can keep its input and use it again, and the same key press can lead to many different outputs.',
      '**Basic:** Asha presses the A key. The key press is the input. The editor turns it into the letter A and adds it to her text: that is processing. The letter A appearing on the screen is the output.',
      '**Practical:** Asha types "asha" and the editor shows "Asha" with a capital letter, because her editor is set to fix capitals. Input: four key presses. Processing: the editor stores the letters and changes the first one to a capital. Output: "Asha" on the screen.',
      '**Progressive:** Asha says "call Mum" to her phone. Input: sound into the microphone. Processing: the phone works out which words were said and finds Mum in the contacts. Output: a ringing sound and Mum’s name on the screen. One job, several inputs and outputs, but still the same three parts.',
    ],
    terms: [
      { term: 'Input', meaning: 'Information going into a computer, such as a key press, a tap, a mouse click or sound.' },
      { term: 'Processing', meaning: 'The computer working on information by following instructions: storing, changing or comparing it.' },
      { term: 'Output', meaning: 'The result a computer gives back, such as text on a screen, a sound or a printed page.' },
    ],
    lab: { id: 'text', caption: 'Processing in action. Delete the text in the box and type your name. Press Next to step through it one letter at a time. Each letter you typed (input) is turned into a number the computer can store (processing). You only need the "char" and "decimal" columns for now; the others come in later courses.' },
    internals: [
      'When you press a key, the keyboard sends a small code to the computer saying which key went down. Software then turns that code into a letter, using the language and capital-letter settings.',
      'The letter is stored as a number. In the lab, capital A is 65 and small a is 97. Processing is mostly work on numbers like these.',
      'To show the letter, the computer looks up its shape in a font and lights up the matching dots (pixels) on the screen. That is output.',
    ],
    experiments: [
      'Open any text editor. Type one letter. Name the input, the processing and the output out loud.',
      'In the lab, type your name once with a capital letter and once without. Which numbers change?',
      'Use a voice assistant or a calculator app for one task. Write down its input, its processing and its output in three short lines.',
    ],
    debug: {
      brief: 'Find the mistake. A friend labels Asha typing the letter A like this: "Input: the screen. Processing: the key press. Output: the letter being stored."',
      hint: 'Ask, for each part: is information going in, being worked on, or coming out to a person?',
      rootCause: 'The labels are in the wrong places. The key press brings information in, so it is input. Turning it into a stored letter is the work, so it is processing. The screen is where the result comes out to Asha, so it is output.',
      fix: 'Input: the key press. Processing: turning it into the letter A and storing it. Output: the letter A shown on the screen.',
    },
    quiz: [
      { q: 'Asha presses the A key. In this job, what is the key press?', options: ['Input', 'Processing', 'Output', 'Storage'], answer: 0, explain: 'The key press brings information into the computer, so it is input. It is not output: output is what comes back to Asha, which here is the letter on the screen.' },
      { q: 'The editor turns the key press into the letter A and adds it to the text. What is that step?', options: ['Processing', 'Input', 'Output', 'A screen'], answer: 0, explain: 'Changing and storing information by following instructions is processing. It can be tempting to call it input, but the information is already inside; now it is being worked on.' },
      { q: 'The letter A appears on the screen. What is that?', options: ['Output', 'Input', 'Processing', 'An instruction'], answer: 0, explain: 'The screen shows the result to a person, so it is output. It is not processing: by the time the letter is shown, the work is already done.' },
      { q: 'A phone’s touchscreen is both input and output. Why?', options: ['You tap it to give information, and it shows results', 'It processes information', 'It stores your files', 'It is made of glass'], answer: 0, explain: 'A tap brings information in, and the picture shows results out. A touchscreen does not process or store your files; other parts do that.' },
    ],
    practical: { task: 'Asha presses the A key and the letter appears on her screen. Is the screen input, processing or output? Type one word.', accept: ['output'], hint: 'Does the screen bring information in, or show a result to Asha?', explain: 'The screen shows the result to a person, so it is output. The key press was the input, and turning it into a stored letter was the processing.' },
  }),

  L({
    id: 'f03', title: 'Hardware you can touch',
    summary: 'Hardware is the physical parts of a computer: the parts you could touch, drop or replace.',
    prerequisites: ['f02'],
    intro: [
      '**Hardware** means the physical parts of a computer. If you could touch it, drop it or carry it to a repair shop, it is hardware. The keyboard, the screen, the battery and the chips inside are all hardware. Knowing the parts helps you understand where your information actually goes.',
      'Think of a kitchen. The oven, the knives and the fridge are the equipment you can touch. The comparison stops working here: you can look inside a fridge and see the food, but you cannot see your name sitting inside a computer chip. It is stored as tiny electrical states, far too small to see.',
      '**Basic:** to type her name, Asha presses the **keyboard**. That is an input device. The letters appear on the **screen**, which is an output device. Both are hardware.',
      '**Practical:** inside Asha’s laptop there are parts she never sees. The **processor** does the work of following instructions. **Memory** holds what she is working on right now. **Storage** keeps her files after the laptop is turned off. The battery powers all of them.',
      '**Progressive:** a phone has the same kinds of parts, squeezed into a smaller case. The touchscreen is both input and output. The microphone and camera are input devices. The speaker is an output device. The processor, memory and storage are hidden inside, just like in the laptop.',
    ],
    terms: [
      { term: 'Hardware', meaning: 'The physical parts of a computer that you can touch.' },
      { term: 'Keyboard', meaning: 'An input device with keys you press to type letters and numbers.' },
      { term: 'Screen', meaning: 'An output device that shows text and pictures. Also called a display or monitor.' },
      { term: 'Processor', meaning: 'The chip that follows instructions. Also called the CPU. A later lesson covers it.' },
      { term: 'Memory', meaning: 'Fast, temporary space for what you are working on right now. Also called RAM.' },
      { term: 'Storage', meaning: 'The part that keeps your files even when the power is off, such as an SSD.' },
    ],
    internals: [
      'Input devices (keyboard, mouse, microphone, camera) turn things you do into electrical signals the computer can read.',
      'Output devices (screen, speaker, printer) turn the computer’s results back into light, sound or paper.',
      'The processor, memory and storage are connected by thin wires on a board inside the case. Information travels between them as electrical signals, millions of times every second.',
    ],
    experiments: [
      'Look at your computer or phone. Point to one input device and one output device. Say which is which.',
      'Find the parts you cannot see from outside: search online for a picture of the inside of your phone or laptop model. Can you spot the battery?',
      'Make a two-column list for your phone: "input" and "output". Put every part you can find (camera, speaker, screen, microphone, buttons) in a column. Which part belongs in both?',
    ],
    debug: {
      brief: 'Find the mistake. Asha says: "My name is stored in the keyboard, because that is where I typed it."',
      hint: 'What does the keyboard do after the key comes back up?',
      rootCause: 'The keyboard is an input device. It only sends a signal when a key is pressed, and then it is done. Her name is kept by the parts inside the computer: first in memory while she works, then in storage when she saves.',
      fix: 'Say: "I typed my name on the keyboard. The computer keeps it in memory, and in storage once I save."',
    },
    quiz: [
      { q: 'Asha wants to type her name. Which piece of hardware does she press?', options: ['The keyboard', 'The screen', 'The battery', 'The storage'], answer: 0, explain: 'The keyboard is the input device you press to type. The screen only shows the result; on a laptop it does not take key presses.' },
      { q: 'Which of these is hardware?', options: ['The battery', 'A text editor', 'A web browser', 'A game you downloaded'], answer: 0, explain: 'You can touch and replace a battery. A text editor, a browser and a game are sets of instructions; you cannot pick them up.' },
      { q: 'Which part keeps Asha’s saved file when the laptop is switched off?', options: ['Storage', 'The screen', 'The keyboard', 'The speaker'], answer: 0, explain: 'Storage is the part designed to keep files without power. The screen only shows things; switch it off and the picture is gone.' },
    ],
    practical: { task: 'Which piece of hardware do you press to type your name? Type one word.', accept: ['keyboard', 'the keyboard'], hint: 'It has a key for every letter.', explain: 'The keyboard is the input device for typing. On a phone, the touchscreen shows a keyboard picture that does the same job.' },
  }),

  L({
    id: 'f04', title: 'Software you use',
    summary: 'Software is the instructions that tell hardware what to do; you cannot touch it, but you use it all day.',
    prerequisites: ['f03'],
    intro: [
      '**Software** is the instructions that tell the hardware what to do. A text editor, a web browser and a game are all software. Each one is called an **app** or **program**. Hardware without software does nothing useful, so every task you do on a computer uses both.',
      'Think of a piano and sheet music. The piano is hardware. The sheet music is software: it tells the player what to play. The comparison stops working here: sheet music needs a person to read it, but software is read and followed by the computer itself, with no person in between.',
      '**Basic:** Asha opens a **text editor** to type her name. The editor is software. The keyboard she types on is hardware. The editor is the reason a key press turns into a letter in a document.',
      '**Practical:** on the same laptop, Asha closes the editor and opens a drawing app. The hardware has not changed at all: same keyboard, same screen. Different software makes the same hardware do a different job.',
      '**Progressive:** Asha installs a new app on her phone. Nothing new arrives in the box; the phone does not get heavier. Installing copies the app’s instructions into the phone’s storage. When she deletes the app, those instructions are removed. Software can be added, changed and removed without touching the hardware.',
    ],
    terms: [
      { term: 'Software', meaning: 'Instructions that tell a computer’s hardware what to do. You cannot touch it.' },
      { term: 'App', meaning: 'Short for application: a piece of software for one kind of job, such as messages or maps.' },
      { term: 'Program', meaning: 'A set of instructions a computer can follow. Apps are programs.' },
      { term: 'Text editor', meaning: 'An app for typing and saving plain text, such as Notepad, TextEdit or gedit.' },
      { term: 'Install', meaning: 'To copy a program into a computer’s storage so it can be used.' },
    ],
    internals: [
      'Software is stored in the same way as any other information: as numbers in storage. When you start an app, its instructions are copied into memory so the processor can follow them.',
      'One special piece of software, the operating system (such as Windows, macOS, Linux, Android or iOS), starts first and runs the other apps. A later lesson covers it.',
      'An update replaces some of an app’s instructions with new ones. That is why an update can fix a problem without changing any hardware.',
    ],
    experiments: [
      'List five apps on your phone or computer. Next to each, write the job it does.',
      'Open a text editor and a web browser one after the other. The keyboard and screen stay the same. What changes?',
      'Look in your phone’s settings for the storage page. How much space does your largest app take? That space is its instructions and data.',
    ],
    debug: {
      brief: 'Find the mistake. A friend sorts these into two groups. "Hardware: keyboard, screen, text editor. Software: web browser."',
      hint: 'For each item, ask: could I pick it up and drop it?',
      rootCause: 'The text editor is in the wrong group. You cannot touch or drop a text editor; it is a set of instructions stored in the computer. It is software, like the browser.',
      fix: 'Hardware: keyboard, screen. Software: text editor, web browser.',
    },
    quiz: [
      { q: 'Asha’s desk has a keyboard, a screen, a mouse and the text editor she uses. Which one is software?', options: ['The text editor', 'The keyboard', 'The screen', 'The mouse'], answer: 0, explain: 'The text editor is a set of instructions; you cannot touch it. The keyboard, screen and mouse are physical parts, so they are hardware.' },
      { q: 'Asha switches from a text editor to a drawing app. What changed?', options: ['The software', 'The hardware', 'The keyboard', 'The battery'], answer: 0, explain: 'Only the software changed. The same keyboard, screen and battery now do a different job because they follow different instructions.' },
      { q: 'What happens when you install an app?', options: ['Its instructions are copied into the device’s storage', 'A new chip is added to the phone', 'The screen gets bigger', 'The battery is replaced'], answer: 0, explain: 'Installing copies software into storage. No hardware is added, which is why a phone does not change weight when you install an app.' },
    ],
    practical: { task: 'Asha uses a text editor, a keyboard, a screen and a charger. Which one is software? Type its name.', accept: ['text editor', 'editor', 'the text editor', 'the editor', 'a text editor'], hint: 'Which one could you not pick up?', explain: 'The text editor is software: instructions the computer follows. The keyboard, screen and charger are hardware you can touch.' },
  }),

  L({
    id: 'f05', title: 'What a program is',
    summary: 'A program is a list of exact instructions that a computer follows one after another, in order.',
    prerequisites: ['f04'],
    intro: [
      'A **program** is a list of exact instructions for a computer. The computer follows them one after another, from the top, in **order**. Every app you used in the last lesson is a program. Writing your own programs starts with this idea: the order of the instructions decides what happens.',
      'Think of instructions for making tea: boil water, put the tea bag in the cup, pour the water. The comparison stops working here: a person would notice if you wrote "pour the water" before "boil water" and fix it. A computer will not notice. It follows the steps exactly as written, even if the result is wrong.',
      '**Basic:** a tiny program has three instructions: show "Hello, ", show "Asha", show "!". The computer follows them top to bottom, and the screen shows `Hello, Asha!`.',
      '**Practical:** saving a file is also a list of steps. Asha opens the editor, types her name, then presses Save. If she pressed Save before typing, the file would be saved empty, and the name typed afterwards would not be in the saved file.',
      '**Progressive:** move the instruction that shows "Hello, " to the bottom. Nothing else changes. The computer now shows `Asha!` and then `Hello, `. Same instructions, different order, different result. You can try it with the program below.',
    ],
    terms: [
      { term: 'Program', meaning: 'A list of exact instructions that a computer follows.' },
      { term: 'Order', meaning: 'Which instruction comes first, second, third. A computer follows instructions in the order they are written.' },
      { term: 'Instruction', meaning: 'One step in a program, such as "show this text".' },
    ],
    program: {
      code: `#include <stdio.h>\n\nint main(void) {\n    printf("Hello, ");\n    printf("Asha");\n    printf("!\\n");\n    return 0;\n}\n`,
      note: 'You do not need to understand every symbol yet. Look only at the three lines that start with printf: each one is an instruction that shows the text inside the quotes. Press Next and watch the output grow one piece at a time, in the same order as the lines. Then try moving one printf line above another and run it again.',
    },
    internals: [
      'The computer keeps track of which instruction is next. After it finishes one, it moves on to the one after it. That is why order matters.',
      'A computer does not check whether a program makes sense. If the steps are in a silly order, it still follows them exactly.',
      'Real programs have thousands or millions of instructions, but each one is followed in the same simple way. Later you will learn instructions that repeat steps or skip them.',
    ],
    experiments: [
      'Write the steps for brushing your teeth as a numbered list of instructions. Ask someone to follow them exactly as written. Did you miss a step?',
      'In the program above, change "Asha" to your own name and run it. What does the screen show?',
      'Move the line with "Hello, " so it is last. Before you run it, write down what you expect to see. Then run it and compare.',
    ],
    debug: {
      brief: 'Find the mistake. This program was meant to show "Hello, Asha!", but it shows "Asha!" and then "Hello, " on the next line. All the right instructions are there. What is wrong?',
      code: `#include <stdio.h>\n\nint main(void) {\n    printf("Asha");\n    printf("!\\n");\n    printf("Hello, ");\n    return 0;\n}\n`,
      hint: 'Read the three printf lines from top to bottom. That is the order the computer follows.',
      rootCause: 'The instructions are in the wrong order. The computer shows "Asha" first because that line is first. The `\\n` at the end of "!" starts a new line, so "Hello, " ends up on the line below.',
      fix: 'Put the lines in this order: "Hello, " first, then "Asha", then "!".',
    },
    quiz: [
      { q: 'Asha wants to save a file with her name in it. Which order of steps works?', options: ['Open the editor, type her name, press Save', 'Press Save, open the editor, type her name', 'Type her name, open the editor, press Save', 'Open the editor, press Save, type her name'], answer: 0, explain: 'The editor must be open before she can type in it, and the name must be typed before Save copies it. Saving before typing gives a file without her name.' },
      { q: 'A program shows "Hello, ", then "Asha", then "!". What appears on the screen?', options: ['Hello, Asha!', 'Asha! Hello,', '!Asha Hello,', 'Nothing, because the computer chooses the order'], answer: 0, explain: 'The computer follows the instructions from top to bottom. It never chooses its own order.' },
      { q: 'Two instructions in a program are swapped. What happens?', options: ['The computer follows the new order, even if the result is wrong', 'The computer notices and swaps them back', 'The computer refuses to run', 'Nothing changes, because order does not matter'], answer: 0, explain: 'A computer does exactly what is written. It does not notice that a step looks out of place.' },
    ],
    practical: { task: 'Put these steps in the right order to save a file: (1) type your name, (2) open the editor, (3) press Save. Type the three numbers in order, with no spaces.', accept: ['213', '2 1 3', '2,1,3', '2, 1, 3'], hint: 'What has to exist before you can type in it?', explain: 'Open the editor (2), type your name (1), then press Save (3). Any other order saves an empty file or has nowhere to type.' },
  }),

  L({
    id: 'f06', title: 'What a programming language does',
    summary: 'A programming language is a way to write instructions with strict rules, so that a tool can turn them into steps the computer can follow.',
    prerequisites: ['f05'],
    intro: [
      'A **programming language** is a way of writing instructions for a computer. It looks a bit like English, but it has strict rules about spelling and punctuation, called **syntax**. The text you write is called **source code**. Languages exist because writing directly in the computer’s own numbers would be far too slow and error-prone for people.',
      'Think of filling in a form at the post office. The form has boxes in fixed places, so the clerk always knows where to find the address. The comparison stops working here: a clerk can guess what a messy form means. The tool that reads source code, called a **compiler**, cannot guess. If a rule is broken, it stops and reports an error.',
      '**Basic:** in the C language, `printf("Hello, Asha!\\n");` means "show the text Hello, Asha! and start a new line". The quotes mark where the text starts and ends. The `\\n` means "new line". The semicolon ends the instruction.',
      '**Practical:** Asha forgets the semicolon and writes `printf("Hello, Asha!\\n")`. A person would still understand. The compiler does not: it reports an error and makes no program, because the rules say every instruction ends with a semicolon.',
      '**Progressive:** Asha leaves out the quotes and writes `printf(Hello);`. Now the compiler thinks Hello is the name of something, not text to show, and it reports that it does not know any Hello. The quotes are not decoration: they tell the compiler "this is text".',
    ],
    terms: [
      { term: 'Programming language', meaning: 'A way of writing instructions for a computer, with exact rules. C is one; Python is another.' },
      { term: 'Syntax', meaning: 'The spelling and punctuation rules of a programming language.' },
      { term: 'Source code', meaning: 'The text of a program, written by a person in a programming language.' },
      { term: 'Compiler', meaning: 'A tool that reads source code and translates it into instructions the computer can run. It is covered in a later lesson.' },
      { term: 'printf', meaning: 'An instruction in C that shows text. The text goes between double quotes.' },
    ],
    program: {
      code: `#include <stdio.h>\n\nint main(void) {\n    printf("Hello, Asha!\\n");\n    return 0;\n}\n`,
      note: 'Look at the printf line. The quotes mark the text, `\\n` starts a new line, and the semicolon ends the instruction. Those rules are what let the compiler understand the line. Press Next and watch the text appear. Then change Asha to your own name, keeping the quotes and semicolon, and run it again.',
    },
    internals: [
      'The computer’s processor cannot read C. It only follows instructions written as numbers, called machine code. A compiler translates the source code into machine code.',
      'The compiler reads source code by following the language’s rules exactly. That is why a missing semicolon or quote stops it: without the rule, it cannot tell where one instruction ends and the next begins.',
      'Different languages have different rules for the same idea. In Python, the greeting is `print("Hello, Asha!")` with no semicolon. The idea is the same; the rules differ.',
    ],
    experiments: [
      'Write down, in plain words, what `printf("Hello, Asha!\\n");` tells the computer to do. Then compare with the note above.',
      'In the program, change Asha to your name and run it. Keep the quotes and the semicolon.',
      'Remove the semicolon at the end of the printf line and run it. Read the message the compiler gives. Then put the semicolon back.',
    ],
    debug: {
      brief: 'Find the mistake. A friend says: "The rules of a programming language are just there to make it look tidy. The compiler can work out what I meant."',
      hint: 'Try removing the semicolon in the program above. Does the compiler work out what you meant?',
      rootCause: 'The compiler cannot guess. It reads the source by following the rules exactly. The rules (quotes around text, a semicolon at the end) are how it knows where text starts and where each instruction ends.',
      fix: 'Follow the rules exactly. When the compiler reports an error, read it: it is telling you which rule was broken and where.',
    },
    quiz: [
      { q: 'Why does a programming language have strict rules?', options: ['So the compiler can understand the source exactly, with no guessing', 'To make programs look nice', 'To make programs run more slowly', 'Because computers only read English'], answer: 0, explain: 'The compiler reads by rules, not by guessing. Tidiness is a side effect; the real reason is that the compiler needs an exact way to tell what each part means.' },
      { q: 'In `printf("Hello, Asha!\\n");` what do the double quotes do?', options: ['Mark where the text to show starts and ends', 'They are shown on the screen', 'They end the instruction', 'They start a new line'], answer: 0, explain: 'Quotes mark the text. They are not shown. The semicolon ends the instruction, and `\\n` starts a new line.' },
      { q: 'Asha writes `printf("Hi")` with no semicolon. What happens?', options: ['The compiler reports an error and makes no program', 'The program runs and shows Hi', 'The computer adds the semicolon for her', 'The program shows Hi;'], answer: 0, explain: 'A missing semicolon breaks a rule, so the compiler stops. It does not add it for her, even though a person could guess what she meant.' },
      { q: 'What is source code?', options: ['The text of a program, written by a person in a programming language', 'The numbers the processor follows', 'The screen output of a program', 'A list of hardware parts'], answer: 0, explain: 'Source code is what a person writes. The numbers the processor follows are machine code, which the compiler produces from the source.' },
    ],
    practical: { task: 'In `printf("Hello, Asha!\\n");` which character ends the instruction? Type the character or its name.', accept: [';', 'semicolon', 'a semicolon', 'the semicolon'], hint: 'Look at the very last character.', explain: 'In C, a semicolon ends each instruction. It is one of the rules that lets the compiler tell where one instruction stops and the next begins.' },
  }),

  L({
    id: 'f07', title: 'What the CPU does',
    summary: 'The CPU is the chip that actually follows a program’s instructions, one small step at a time, billions of times a second.',
    prerequisites: ['f06'],
    intro: [
      'The **CPU** (central processing unit, also called the processor) is the chip that actually does the work. It reads a program’s instructions one by one and carries them out: adding numbers, comparing them, and copying them from place to place. Every app you run, from a text editor to a game, is followed by the CPU.',
      'Think of the CPU as a very fast clerk at a desk. The clerk reads one instruction card, does exactly what it says, and picks up the next. The comparison stops working here: a clerk can only do a few cards a minute, but a CPU does billions of instructions every second, and each one is much simpler than anything a clerk would bother writing down.',
      '**Basic:** Asha presses the A key. The CPU runs the editor’s instructions that store the letter and tell the screen to show it. The keyboard only sent a signal; the CPU did the work.',
      '**Practical:** Asha’s editor counts the letters in her text and shows "4 characters" for Asha. Counting is many tiny steps: look at a letter, add 1 to the count, move to the next letter. The CPU carries out every one of those steps.',
      '**Progressive:** while Asha types, the CPU is also running the clock, the music player and the Wi-Fi. It switches between these jobs so quickly that they all seem to happen at once. Many CPUs also have several **cores**, each able to follow its own list of instructions at the same time.',
    ],
    terms: [
      { term: 'CPU', meaning: 'Central processing unit: the chip that follows a program’s instructions. Also called the processor.' },
      { term: 'Core', meaning: 'One part of a CPU that can follow instructions by itself. A CPU with four cores can do four things at the same moment.' },
    ],
    lab: { id: 'cpu', caption: 'A look inside a real CPU, for orientation only: you do not need to know any of the names on screen yet. Press Next and watch which boxes light up. The boxes on the left are inside the CPU; the memory boxes on the right only hold the instructions and the number. All the work happens inside the CPU.' },
    internals: [
      'The CPU does not store your files. It works with a small number of values at a time and fetches the rest from memory when it needs them.',
      'Each instruction the CPU follows is very small, such as "add 5 to this number". Everything bigger, like counting letters or showing a picture, is built from many of these.',
      'The CPU follows instructions in machine code: numbers it is built to understand. That is why source code has to be translated first, as the last lesson said.',
    ],
    experiments: [
      'Find your computer’s CPU name. On Windows open Settings > System > About; on a Mac open the Apple menu > About This Mac; on Linux run `lscpu` in a terminal. How many cores does it list?',
      'Open the task manager (Windows: Ctrl+Shift+Esc; Mac: Activity Monitor; Linux: System Monitor). Watch the CPU percentage while you type in an editor, and then while you play a video. Which uses more?',
      'In the lab, count how many steps (presses of Next) it takes to finish three instructions. Why do you think one instruction needs several steps?',
    ],
    debug: {
      brief: 'Find the mistake. A friend says: "When I type my name, the keyboard does the work and the screen remembers what I typed."',
      hint: 'Which part follows the editor’s instructions?',
      rootCause: 'The keyboard only sends a signal and the screen only shows a picture. The CPU does the work: it follows the editor’s instructions to store the letter in memory and tell the screen what to draw.',
      fix: 'Say: "The keyboard sends my key press. The CPU follows the editor’s instructions to store it and show it on the screen."',
    },
    quiz: [
      { q: 'Asha types her name. Which part follows the editor’s instructions to store and show each letter?', options: ['The CPU', 'The keyboard', 'The screen', 'The battery'], answer: 0, explain: 'The CPU carries out instructions. The keyboard only sends a key press, so it is tempting but wrong: it does no processing at all.' },
      { q: 'Roughly how many instructions can a modern CPU follow in one second?', options: ['Billions', 'About ten', 'About a hundred', 'Exactly one'], answer: 0, explain: 'Modern CPUs follow billions of simple instructions every second. That speed is why tiny steps add up to big jobs quickly.' },
      { q: 'What does it mean that a CPU has four cores?', options: ['It can follow four lists of instructions at the same moment', 'It has four screens', 'It stores four files', 'It is four times heavier'], answer: 0, explain: 'Each core can follow its own instructions. Cores are not storage and are not screens.' },
    ],
    practical: { task: 'Which part of the computer actually carries out a program’s instructions? Give its three-letter short name.', accept: ['cpu', 'the cpu'], hint: 'Central ______ unit.', explain: 'The CPU (central processing unit) follows every instruction. Other parts bring information in, hold it, or show it.' },
  }),

  L({
    id: 'f08', title: 'RAM while you work',
    summary: 'RAM is fast memory that holds what you are working on right now, and it loses everything when the power goes off.',
    prerequisites: ['f07'],
    intro: [
      '**RAM** (random-access memory) is where the computer keeps what you are working on right now: the apps that are open and the text you have typed but not yet saved. The CPU can read and change RAM very quickly. But RAM is **volatile**: when the power goes off, everything in it is lost. That is why unsaved work can disappear.',
      'Think of RAM as a whiteboard on your desk. It is quick to write on and easy to change. The comparison stops working here: a whiteboard keeps its writing when the lights go off, but RAM is wiped the moment it loses power, with nothing left behind.',
      '**Basic:** Asha types her name in the editor. Until she saves, the name exists only in RAM. The screen shows it, but no file holds it yet.',
      '**Practical:** Asha types her name, does not save, and the laptop battery runs out. She charges it and turns it back on. The editor opens empty: her name was only in RAM, and RAM was wiped when the power went. (Some editors save a recovery copy every few minutes, but that is the editor saving for her, not RAM keeping it.)',
      '**Progressive:** Asha saves, then adds her surname, then the laptop crashes. When she reopens the file, her first name is there but her surname is not. The saved part reached storage; the change after it was still only in RAM.',
    ],
    terms: [
      { term: 'RAM', meaning: 'Random-access memory: fast memory that holds open apps and unsaved work. It is emptied when the power is off.' },
      { term: 'Volatile', meaning: 'Loses its contents when the power is off. RAM is volatile.' },
      { term: 'Unsaved', meaning: 'Changed in the app but not yet written to storage, so it exists only in RAM.' },
    ],
    lab: { id: 'text', caption: 'This is what your name looks like while it sits in RAM: a list of numbers, one per letter for plain English letters. Delete the text in the box, type your name, and step through it. Count the bytes at the end: that is how much RAM your name takes up in the editor’s text (the editor itself uses much more).' },
    internals: [
      'RAM is made of tiny cells that hold electrical charge. The charge leaks away in a fraction of a second unless it is refreshed again and again. With no power, nothing refreshes it, so the contents are lost.',
      'When you open an app, its instructions are copied from storage into RAM, because the CPU can reach RAM much faster than storage.',
      'A typical laptop has 8 to 32 gigabytes of RAM. Asha’s name needs about 4 bytes of that. A byte is one small number between 0 and 255.',
    ],
    experiments: [
      'Open a text editor and type your name. Close the editor and choose not to save. Open it again. What is left?',
      'Open the task manager (or Activity Monitor) and find the memory section. Open five browser tabs and watch the memory used go up. Close them and watch it go down.',
      'Find out whether your favourite editor or notes app has autosave. Type something, wait a minute, force the app to close, and reopen it. Did autosave rescue your text? Where do you think it kept it?',
    ],
    debug: {
      brief: 'Find the mistake. Asha says: "I can see my name on the screen, so it is safe. I can turn off the laptop and it will still be there tomorrow."',
      hint: 'Where does text live before you save it?',
      rootCause: 'Text shown on the screen but not saved lives only in RAM. RAM is volatile, so turning the laptop off wipes it. Seeing it on the screen does not mean it is saved.',
      fix: 'Press Save before turning the laptop off. Saving copies the text from RAM to storage, which keeps it without power.',
    },
    quiz: [
      { q: 'Asha types her name and does not save. The battery dies. What is the risk?', options: ['Her name is lost, because it was only in RAM', 'Her name is safe, because the screen showed it', 'Her name moves into the keyboard', 'The CPU keeps it until tomorrow'], answer: 0, explain: 'Unsaved text exists only in RAM, which is wiped when power is lost. The screen showing it does not mean it was saved, which is the tempting mistake.' },
      { q: 'Why does the computer use RAM at all, if it forgets everything?', options: ['The CPU can read and change it very quickly', 'It is the only place files can be kept', 'It keeps data forever', 'It is part of the keyboard'], answer: 0, explain: 'RAM is fast, so the CPU can work quickly. Keeping data forever is the job of storage, not RAM.' },
      { q: 'Asha saves her first name, then types her surname, then the laptop crashes. What will she find when she reopens the file?', options: ['Her first name only', 'Her first name and surname', 'Nothing at all', 'Only her surname'], answer: 0, explain: 'The saved part reached storage and survives. The surname was typed after the save, so it was only in RAM and was lost.' },
    ],
    practical: { task: 'In a plain editor with no autosave, Asha types her 4-letter name, does not save, and the power goes off. How many letters of that unsaved text survive? Type a number.', accept: ['0', 'zero', 'none'], hint: 'Where was the text kept, and what happens to it without power?', explain: 'Unsaved text lives only in RAM, and RAM loses everything when the power goes off. Nothing survives.' },
  }),

  L({
    id: 'f09', title: 'Storage after shutdown',
    summary: 'Storage keeps files even when the power is off; saving copies your work from RAM to storage, and opening copies it back.',
    prerequisites: ['f08'],
    intro: [
      '**Storage** is the part of a computer that keeps information when the power is off. Your photos, documents and apps all live in storage, in **files**. A file is a named piece of stored information, such as `name.txt`. Files are grouped in **folders**. **Saving** copies your work from RAM into a file in storage. **Opening** copies it back into RAM so you can work on it.',
      'Think of storage as a filing cabinet and RAM as your desk. You work on the desk; when you are done, you put the page in a labelled folder in the cabinet. Tomorrow you find it by its label. The comparison stops working here: when you take a page out of a cabinet, the cabinet is empty. When you open a file, the computer only copies it into RAM; the file stays in storage too.',
      '**Basic:** Asha types her name and presses Save. The editor asks for a name and a place. She types `name.txt` and picks the Documents folder. Now her name is in storage.',
      '**Practical:** the next day Asha turns on the laptop, opens the editor, chooses Open, goes to Documents and picks `name.txt`. Her name appears. It survived the night because it was in storage, not only in RAM.',
      '**Progressive:** Asha opens `name.txt`, adds her surname, and closes the editor without saving. Tomorrow the file still holds only her first name. Opening made a copy in RAM; the change was made to that copy, and only saving would have written it back to storage.',
    ],
    terms: [
      { term: 'Storage', meaning: 'The part that keeps information without power, such as an SSD, a hard disk or a phone’s flash memory.' },
      { term: 'File', meaning: 'A named piece of information kept in storage, such as name.txt.' },
      { term: 'Folder', meaning: 'A named group of files, such as Documents. Also called a directory.' },
      { term: 'Saving', meaning: 'Copying your work from RAM into a file in storage.' },
      { term: 'Opening', meaning: 'Copying a file from storage into RAM so an app can show it and change it.' },
    ],
    lab: { id: 'text', caption: 'Saving copies these same numbers from RAM into a file in storage. Delete the text in the box and type exactly what you would save, such as your name. The byte count at the end is how big a file holding only that text would be. (Many editors also add one invisible "new line" byte at the end when they save.)' },
    internals: [
      'Most laptops and phones use an SSD or flash memory for storage. It keeps data by trapping electrical charge in cells that hold it for years without power.',
      'Storage is much slower than RAM but holds much more. A laptop might have 16 GB of RAM and 512 GB of storage.',
      'A file’s name and folder are kept in a list on the storage, so the computer can find the file again. Organising that list is the job of the operating system, the subject of a later lesson.',
    ],
    experiments: [
      'Open a text editor, type your name and save it as name.txt in your Documents folder. Close the editor. Reopen it and open the file. Is your name there?',
      'Turn your computer off and on again, then open name.txt. What does this tell you about storage?',
      'Look at the file’s size (right-click > Properties on Windows, Get Info on a Mac, or `ls -l name.txt` on Linux). Compare it with the byte count in the lab. If it is one larger, that is the new line many editors add at the end.',
    ],
    debug: {
      brief: 'Find the mistake. Asha opens name.txt, adds her surname, closes the editor and clicks "Don’t Save". She says: "My surname is in the file now, because I typed it into the file."',
      hint: 'When you open a file, where is the copy you are typing into?',
      rootCause: 'Opening copies the file into RAM. Asha typed into that copy. Closing without saving threw the copy away, so the file in storage still holds only her first name.',
      fix: 'Press Save before closing. That copies the changed text from RAM back into the file in storage.',
    },
    quiz: [
      { q: 'Asha saved name.txt in Documents yesterday. How does she get her name back today?', options: ['Open the editor, choose Open, go to Documents and pick name.txt', 'Type her name again; the computer will match it', 'Look in RAM', 'Wait for the file to appear on screen by itself'], answer: 0, explain: 'A saved file is found by its folder and name, then opened. RAM was wiped when the laptop was off, so looking there is the tempting but wrong answer.' },
      { q: 'What does saving do?', options: ['Copies the work from RAM into a file in storage', 'Moves the work from storage into RAM', 'Deletes the work from RAM', 'Sends the work to the CPU'], answer: 0, explain: 'Saving writes to storage. Copying from storage into RAM is what opening does.' },
      { q: 'Which part keeps name.txt when the laptop is switched off overnight?', options: ['Storage', 'RAM', 'The CPU', 'The screen'], answer: 0, explain: 'Storage keeps data without power. RAM is volatile and is wiped when the power goes off.' },
    ],
    practical: { task: 'Yesterday Asha saved her name in a file called name.txt in her Documents folder. Today, what is the exact file name she should look for? Type it.', accept: ['name.txt'], hint: 'It is the name she typed when she saved.', explain: 'Files are found by name (and folder). Opening name.txt copies it from storage into RAM so the editor can show her name.' },
  }),

  L({
    id: 'f10', title: 'How instructions run',
    summary: 'The CPU runs a program by repeating three steps for each instruction: fetch it, decode it, and execute it.',
    prerequisites: ['f09'],
    intro: [
      'The CPU runs a program by repeating three steps, over and over. **Fetch**: get the next instruction from memory. **Decode**: work out what the instruction means. **Execute**: do it. Then it moves to the next instruction and repeats. This loop is how every program runs, from a greeting to a game.',
      'Think of following a recipe card by card. Pick up the next card (fetch), read it (decode), do what it says (execute), then pick up the next one. The comparison stops working here: you might skip a card you think is pointless. The CPU never skips or rearranges unless an instruction itself tells it to jump somewhere else.',
      '**Basic:** one instruction says "put 13 in the box called n". The CPU fetches it, decodes it as "store a number", and executes it. Now n holds 13.',
      '**Practical:** the next instruction says "add 5 to n". Fetch: get it from memory. Decode: it means "add 5 to the number in n". Execute: 13 + 5 = 18, and 18 is written back into n. You can watch this in the lab below.',
      '**Progressive:** when Asha presses a key, the editor runs many instructions like these: store the letter, add 1 to the letter count, tell the screen to draw it. Each one goes through fetch, decode and execute. A modern CPU repeats this loop billions of times a second, which is why the letter appears instantly.',
    ],
    terms: [
      { term: 'Fetch', meaning: 'Get the next instruction from memory.' },
      { term: 'Decode', meaning: 'Work out what an instruction means and what it needs.' },
      { term: 'Execute', meaning: 'Carry out the instruction, such as adding two numbers.' },
      { term: 'Program counter', meaning: 'A value inside the CPU that remembers where the next instruction is. In the lab it is called RIP.' },
    ],
    lab: { id: 'cpu', caption: 'Follow one instruction to its result. The CPU runs three instructions: put 13 in n, add 5 to n, then load n. Press Next and watch the step names along the top (Fetch, Decode, Execute and some smaller steps in between). Watch for the moment the number stored for n changes from 13 to 18. Ignore the other names for now.' },
    internals: [
      'The CPU keeps a **program counter**: it holds where in memory the next instruction is. After each instruction, it moves forward to the one after. Fetch reads from that place.',
      'The instructions are stored in RAM as numbers. Decoding means the CPU reads those numbers and sets itself up to do the right job, such as adding.',
      'Real CPUs overlap these steps: while one instruction executes, the next is already being fetched. The result is the same as doing them one at a time, just faster.',
    ],
    experiments: [
      'Write three instructions for a friend, such as "write 13", "add 5", "say the answer". Have them say "fetch, decode, execute" out loud for each one.',
      'In the lab, stop when the add instruction is being executed. What number is in n just before, and just after?',
      'In the lab, count how many presses of Next the add instruction takes from fetch to the end. Which of those steps actually changes a number?',
    ],
    debug: {
      brief: 'Find the mistake. A friend describes how the CPU runs "add 5 to n": "First it executes the addition, then it fetches the instruction, then it decodes it."',
      hint: 'Can you do what an instruction says before you have read it?',
      rootCause: 'The order is wrong. The CPU cannot execute an instruction it has not fetched yet, and it cannot do it before it knows what it means. The order is always fetch, then decode, then execute.',
      fix: 'Fetch "add 5 to n" from memory, decode it as an addition, then execute it: 13 + 5 = 18, stored back in n.',
    },
    quiz: [
      { q: 'What are the three steps the CPU repeats for each instruction, in order?', options: ['Fetch, decode, execute', 'Execute, fetch, decode', 'Decode, execute, fetch', 'Save, open, close'], answer: 0, explain: 'The CPU must get the instruction first, then understand it, then do it. Save, open and close are things apps do with files, not CPU steps.' },
      { q: 'n holds 13. The CPU fetches, decodes and executes "add 5 to n". What does n hold now?', options: ['18', '13', '5', '135'], answer: 0, explain: 'Executing the add computes 13 + 5 = 18 and stores it in n. It is not 135: the CPU adds the numbers, it does not join their digits.' },
      { q: 'During which step does the number in n actually change?', options: ['Execute', 'Fetch', 'Decode', 'None of the steps'], answer: 0, explain: 'Fetch only reads the instruction, and decode only works out its meaning. The change happens when the instruction is executed.' },
      { q: 'How does the CPU know which instruction to fetch next?', options: ['The program counter holds where the next instruction is', 'It picks one at random', 'It asks the keyboard', 'It always runs the last instruction first'], answer: 0, explain: 'The program counter remembers the place of the next instruction and moves forward after each one.' },
    ],
    practical: { task: 'An instruction says: add 5 to the number in n. Before it runs, n holds 13. What does n hold after the CPU executes it? Type a number.', accept: ['18'], hint: 'Fetch and decode do not change n. Execute does the adding.', explain: 'The CPU fetches the instruction, decodes it as "add 5 to n", and executes it: 13 + 5 = 18, written back into n.' },
  }),

  L({
    id: 'f11', title: 'What a compiler does',
    summary: 'A compiler translates source code into machine code once, before the program runs; the result is an executable file you can run again and again.',
    prerequisites: ['f10'],
    intro: [
      'A **compiler** is a program that translates **source code** (the text a person writes) into **machine code** (the numbers the CPU follows). It does this once, before the program runs. The result is saved as an **executable**: a file you can run as many times as you like without translating again. Source code is for people to read and change; the executable is for the CPU.',
      'Think of translating a recipe book from English into Japanese and printing the result. You translate once, and then a Japanese cook can use the printed book every day. The comparison stops working here: if you change one word in the English book, the printed Japanese book does not change by itself. You must translate again. In the same way, after changing source code you must compile again.',
      '**Basic:** Asha writes the greeting in a file called `hello.c`. That is source code. She runs the compiler, gcc, with `gcc hello.c -o hello`. It reads `hello.c` and writes a new file, `hello`: the executable.',
      '**Practical:** Asha runs `./hello` and sees `Hello, Asha!`. Tomorrow she runs `./hello` again. It still works, and the compiler does not run at all: the translation was done once and saved in storage.',
      '**Progressive:** Asha changes the text in `hello.c` to say `Hi, Asha!` and runs `./hello` straight away. It still says `Hello, Asha!`. The executable was made from the old source. Only after she compiles again does `./hello` show the new greeting.',
    ],
    terms: [
      { term: 'Compiler', meaning: 'A program that translates source code into machine code before the program runs. gcc is a compiler for C.' },
      { term: 'Source code', meaning: 'The text of a program, written by a person, such as the file hello.c.' },
      { term: 'Machine code', meaning: 'Instructions written as numbers that the CPU can fetch, decode and execute.' },
      { term: 'Executable', meaning: 'A file of machine code that the computer can run, such as hello.' },
      { term: 'gcc', meaning: 'A widely used C compiler, the one this site uses for real runs.' },
    ],
    program: {
      code: `#include <stdio.h>\n\nint main(void) {\n    printf("Hello, Asha!\\n");\n    printf("See you tomorrow.\\n");\n    return 0;\n}\n`,
      note: 'What you see here is source code. To let you watch it line by line, this site steps through the source directly. A real build is different: gcc translates the whole file into an executable first, and then the CPU runs the machine code with no source in sight. Press Next and watch the two lines of output appear. Then use "Open in playground" to compile it for real.',
    },
    internals: [
      'The compiler checks the source against the language’s rules first. If a rule is broken, it reports an error and makes no executable. This is when a missing semicolon is caught: before the program ever runs.',
      'The executable contains only machine code and the data it needs, such as the text "Hello, Asha!". The source file is not inside it, which is why you can delete hello.c and still run hello.',
      'Machine code is made for one kind of CPU and operating system. An executable built for a laptop’s CPU will not run on a phone with a different kind of CPU; the source has to be compiled again for that CPU.',
    ],
    experiments: [
      'Look at a file name ending in .c and one with no ending (or .exe on Windows). Which is source and which is an executable? Which one could you read in a text editor?',
      'In the program above, change "See you tomorrow." to your own message and run it again. On this site, stepping always starts again from the source you see, so the output changes.',
      'If you have gcc (Linux, or a Mac with the developer tools): save the program as hello.c, run `gcc hello.c -o hello` and then `./hello`. Change the message, run `./hello` again without compiling, and see that it still prints the old text.',
    ],
    debug: {
      brief: 'Find the mistake. Asha changes hello.c, then runs ./hello right away. The old message appears. She says: "The computer ignored my change."',
      code: `#include <stdio.h>\n\nint main(void) {\n    printf("Hi, Asha!\\n");\n    return 0;\n}\n`,
      hint: 'Which file does ./hello run: the source or the executable? When was the executable made?',
      rootCause: 'The computer did not ignore anything. ./hello runs the executable, which was translated from the old source. Changing hello.c does not change hello until the compiler runs again.',
      fix: 'Compile again with `gcc hello.c -o hello`, then run `./hello`. Now the executable is made from the new source and shows "Hi, Asha!".',
    },
    quiz: [
      { q: 'Which of these is source code?', options: ['hello.c, the text Asha wrote', 'hello, the file the compiler made', 'The text Hello, Asha! on the screen', 'The CPU'], answer: 0, explain: 'Source code is the text a person writes. The file the compiler made is the executable: machine code for the CPU, not text for people.' },
      { q: 'When does the compiler translate the program?', options: ['Once, before the program runs', 'Every time the program shows a letter', 'Only after the program finishes', 'Never; the CPU reads C directly'], answer: 0, explain: 'A compiler translates once, ahead of time, and saves an executable. The CPU cannot read C, so the translation is needed.' },
      { q: 'Asha changes hello.c but does not compile again. What does ./hello show?', options: ['The old message', 'The new message', 'An empty screen', 'The source code'], answer: 0, explain: 'The executable was made from the old source and has not changed. It is tempting to expect the new message, but only compiling again updates the executable.' },
      { q: 'Asha deletes hello.c but keeps hello. Can she still run ./hello?', options: ['Yes, the executable does not need the source to run', 'No, the executable reads the source each time', 'Only if she retypes the source', 'Only on a different computer'], answer: 0, explain: 'The executable already contains the machine code. The source is only needed to make a new executable.' },
    ],
    practical: { task: 'Asha writes her program in hello.c and compiles it into hello. Is hello.c the source or the executable? Type one word.', accept: ['source', 'source code', 'the source'], hint: 'Which file did she write by hand?', explain: 'hello.c is the source code she wrote. The compiler translated it into the executable hello, which is the file the CPU runs.' },
  }),

  L({
    id: 'f12', title: 'What an operating system does',
    summary: 'The operating system is the software that runs the computer itself: it manages files, memory, programs and devices for every app.',
    prerequisites: ['f11'],
    intro: [
      'The **operating system** (OS) is the main software that runs the computer. Windows, macOS, Linux, Android and iOS are operating systems. It starts when the computer turns on, and it runs every other app. It decides which app gets the CPU, gives each app its own part of RAM, talks to devices, and manages all the **files** in storage. Apps do not do these jobs themselves; they ask the OS.',
      'Think of the OS as the manager of a library. Readers (apps) do not walk into the stacks and move books themselves. They ask at the desk, and the librarian knows where every book goes and who is allowed to take it. The comparison stops working here: a librarian may say "come back tomorrow", but the OS answers most requests in a tiny fraction of a second.',
      '**Basic:** Asha presses Save in the editor. The editor does not decide where on the storage her name goes. It asks the OS: "please save this text as name.txt in Documents". The OS finds free space, writes the bytes, and records the file name in its list.',
      '**Practical:** tomorrow Asha double-clicks name.txt. The OS looks up the file in its list, starts the editor, and gives the editor the file’s contents. The editor shows her name.',
      '**Progressive:** while Asha’s editor is open, a music app is playing and a browser is downloading. The OS shares the CPU between all three, keeps each app’s part of RAM separate so one cannot spoil another’s, and makes sure both the editor and the browser can save files without overwriting each other.',
    ],
    terms: [
      { term: 'Operating system', meaning: 'The main software that runs the computer and manages files, memory, programs and devices. Short form: OS.' },
      { term: 'OS', meaning: 'Short for operating system.' },
      { term: 'Files', meaning: 'Named pieces of information in storage. The OS keeps track of where each one is.' },
    ],
    internals: [
      'The OS keeps a list for each storage device saying which file names exist, which folder each is in, and which parts of the storage hold its bytes. This organisation is called a file system.',
      'When an app wants to read or save a file, it makes a request to the OS, called a system call. The app never writes directly to the storage hardware.',
      'The OS also protects files: it checks whether the person or app asking is allowed to read or change a file before doing it.',
    ],
    experiments: [
      'Find out which operating system your computer and your phone use, and which version. (Look in Settings > About.)',
      'Open your file manager (File Explorer, Finder, or Files on Linux). Find name.txt from the earlier lesson. The file manager is an app that shows you the OS’s list of files.',
      'Rename name.txt to myname.txt in the file manager, then open it in the editor. Your name is still inside. What changed: the contents, or only the OS’s record of the name?',
    ],
    debug: {
      brief: 'Find the mistake. A friend says: "When I press Save, the text editor writes my name straight onto the storage chip and decides where it goes."',
      hint: 'Two different apps both save files to the same storage. Who makes sure they do not overwrite each other?',
      rootCause: 'The editor does not manage the storage. It asks the OS to save the file. The OS decides where the bytes go, records the file name, and keeps different apps’ files from overwriting each other.',
      fix: 'Say: "When I press Save, the editor asks the operating system to save my text as a file, and the OS manages where it is stored."',
    },
    quiz: [
      { q: 'Who manages the files in storage: where they go and what they are called?', options: ['The operating system', 'The text editor', 'The keyboard', 'The CPU on its own, with no software'], answer: 0, explain: 'The OS manages files for every app. The editor is tempting because Asha pressed Save in it, but the editor only asks the OS to save.' },
      { q: 'Which of these is an operating system?', options: ['Android', 'A text editor', 'A web browser', 'A keyboard'], answer: 0, explain: 'Android runs the phone and all its apps. A text editor and a browser are apps that run on top of an operating system, and a keyboard is hardware.' },
      { q: 'Asha’s editor, browser and music app are all open. What does the OS do?', options: ['Shares the CPU and RAM between them and manages their files', 'Closes all but one', 'Lets each app write anywhere in storage', 'Nothing; apps manage themselves'], answer: 0, explain: 'The OS shares the hardware between apps and keeps them from interfering with each other. Letting every app write anywhere would let one app destroy another’s files.' },
    ],
    practical: { task: 'When Asha saves name.txt, which software decides where on the storage the bytes go? Type its name or short form.', accept: ['operating system', 'os', 'the operating system', 'the os', 'an operating system'], hint: 'It is the software that runs the computer itself and every app on it.', explain: 'The operating system manages files. The editor asks it to save; the OS decides where the bytes go and records the file name.' },
  }),

  L({
    id: 'f13', title: 'How software reaches hardware',
    summary: 'An app never controls hardware directly: it asks the operating system, which uses a driver to talk to the device.',
    prerequisites: ['f12'],
    intro: [
      'An app never controls hardware directly. It asks the operating system, and the OS uses a **driver** to talk to the device. A driver is a small piece of software that knows how to work one particular kind of device, such as one model of printer. This chain (app → OS → driver → device) is how every key press, every saved file and every printed page travels.',
      'Think of sending a letter abroad. You (the app) hand it to the post office (the OS). The post office passes it to a local carrier (the driver) who knows the streets in that town and delivers it to the door (the device). The comparison stops working here: a carrier can find a house with a wrong number. A driver cannot guess; it must send each device exactly the signals it was built to understand.',
      '**Basic:** Asha opens name.txt and presses Print. The editor asks the OS to print her name. The OS passes the job to the printer’s driver, which turns it into the exact commands that printer understands and sends them over USB or Wi-Fi. The printer puts her name on paper.',
      '**Practical:** Asha saves name.txt. The editor asks the OS to save. The OS decides where the bytes go and hands them to the storage driver, which tells the SSD exactly where to write them.',
      '**Progressive:** Asha runs her greeting program from the last lessons. `printf` does not light up the screen itself. It asks the OS to write `Hello, Asha!` to the terminal. The terminal app draws the letters, and the OS and the graphics driver pass the picture to the screen. Even one line of output travels the whole chain.',
    ],
    terms: [
      { term: 'Driver', meaning: 'Software that lets the operating system work one kind of device, such as a printer, a graphics card or an SSD.' },
      { term: 'Device', meaning: 'A piece of hardware the computer uses, such as a printer, a screen, a keyboard or storage.' },
      { term: 'Terminal', meaning: 'An app that shows text output from programs and lets you type commands.' },
    ],
    internals: [
      'Every model of device can need different signals. The driver hides that difference, so the editor can say "print this" without knowing the printer’s model.',
      'Drivers run as part of the operating system, with special permission to talk to hardware. Ordinary apps do not have that permission, which protects the computer from a faulty app.',
      'When you plug in a new printer, the OS looks for a matching driver. If it cannot find one, the printer will not work, even though the cable is fine.',
    ],
    experiments: [
      'Print or "Print to PDF" your name.txt. List the chain it travelled: which app, the OS, which driver, which device.',
      'Look at your computer’s list of devices and drivers (Windows: Device Manager; Mac: System Information; Linux: run `lsusb` or `lspci` in a terminal). Find your keyboard and your storage.',
      'Plug in a USB stick or headphones and watch for a message that the device is ready. That pause is the OS finding and starting the right driver.',
    ],
    debug: {
      brief: 'Find the mistake. A friend draws the path for printing like this: "Text editor → printer." Then the printer is replaced with a new model and printing stops working, even though the cable is fine. The friend is confused.',
      hint: 'What is missing between the editor and the printer?',
      rootCause: 'The drawing skips two links. The editor asks the operating system, and the OS uses a driver made for that printer model. The new printer needs its own driver; without it, the OS cannot talk to it.',
      fix: 'Draw it as: text editor → operating system → printer driver → printer. Install the driver for the new printer model.',
    },
    quiz: [
      { q: 'Asha presses Print in her editor. In what order does the job travel?', options: ['Editor → operating system → printer driver → printer', 'Editor → printer', 'Printer → driver → operating system → editor', 'Editor → printer driver → printer, without the OS'], answer: 0, explain: 'Apps ask the OS, and the OS uses the driver to talk to the device. Skipping the OS is tempting, but ordinary apps are not allowed to reach hardware directly.' },
      { q: 'What does a driver do?', options: ['Lets the operating system work one kind of device', 'Stores files when the power is off', 'Translates C source code into machine code', 'Shows text on the screen by itself'], answer: 0, explain: 'A driver knows the exact signals for a device. Translating source code is the compiler’s job, and keeping files is storage’s job.' },
      { q: 'A new printer is plugged in and the cable works, but nothing prints. What is the most likely reason?', options: ['The OS has no driver for that printer', 'The editor is out of ink', 'The CPU has too many cores', 'The file was never saved'], answer: 0, explain: 'Without the right driver, the OS cannot talk to the device. An unsaved file can still be printed, so that is not the reason.' },
      { q: 'A program uses printf to show Hello, Asha!. Who does printf ask to deliver the text?', options: ['The operating system', 'The screen directly', 'The keyboard', 'The compiler'], answer: 0, explain: 'printf asks the OS to write the text. The compiler only ran earlier, to make the executable; it is not involved when the program runs.' },
    ],
    practical: { task: 'The small piece of software the operating system uses to talk to one particular kind of device is called a ______. Type one word.', accept: ['driver', 'device driver', 'a driver'], hint: 'A printer needs one, and a new model may need a new one.', explain: 'A driver knows the exact signals a device understands. Apps ask the OS; the OS uses the driver; the driver talks to the device.' },
    revisitedIn: ['m3-first', 'm8-syscall', 'm8-vfs', 'm14-model'],
  }),
];
