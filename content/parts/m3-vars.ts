import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-vars split into 12 one-idea lessons. Every program uses a "prefilled output shell": the printf
// lines are given and explained in the note, and the lesson's new idea is the only new thing.
export const m3VarsParts: Lesson[] = [
  L({
    id: 'm3-vars.1', title: 'What is a variable',
    summary: 'A variable is a named box in memory that holds one value.',
    prerequisites: ['m3-first'],
    intro: [
      'A **variable** is a named box in the computer\'s memory that holds one value. **Memory** (RAM) is where a running program keeps its data. You choose the name; the program can read the value in the box, and later put a new value in.',
      'In `int score = 10;` the box is named `score`, it holds a whole number (that is what `int` means), and it starts with the value 10. The next lessons take this line apart piece by piece. For now, read it as "make a box called score and put 10 in it".',
      'Why use one? A name lets you use the same value in many places. In `printf("score: %d\\n", score);` the `%d` is a **placeholder**: printf prints the text around it as written and replaces `%d` with the value stored in `score`.',
    ],
    terms: [
      { term: 'Variable', meaning: 'A named piece of memory that holds one value.' },
      { term: 'Value', meaning: 'The data stored in a variable, such as the number 10.' },
      { term: 'Memory (RAM)', meaning: 'Where a running program keeps its data.' },
      { term: '%d', meaning: 'A placeholder in printf\'s text: it is replaced by the value of the next whole-number argument.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int score = 10;                 // a box named score, holding 10\n    printf("score: %d\\n", score);\n    printf("again: %d\\n", score);\n    return 0;\n}\n`, note: 'The two printf lines are the prefilled output shell: each prints its label, and %d is replaced by the number stored in score. The only new line is int score = 10;. Step it and watch score appear in the Variables panel with the value 10. Both printf lines read the same box, so both print 10.' },
    internals: [
      'The compiler sets aside room for score in main\'s **stack frame**, the area of memory a running function uses for its own variables. m3-vars.11 looks at that memory byte by byte.',
      'The name score exists only in your source code. The compiled machine code refers to the box by its position in memory. (Compiling with -g keeps the names in a separate table so a debugger can show them.)',
      'Reading a variable does not empty it: printf receives a copy of the value, so score still holds 10 after both printf calls.',
    ],
    experiments: [
      'Example 1: `int score = 10;` then `printf("%d\\n", score);` prints `10`. printf looks in the box named score and prints the number it finds there.',
      'Example 2: `int lives = 3;` then `printf("lives: %d\\n", lives);` prints `lives: 3`. The text outside %d is printed exactly as written; %d becomes the value.',
      'Example 3: `int a = 4;` and `int b = 9;` then `printf("%d %d\\n", a, b);` prints `4 9`. Two names, two separate boxes, two values. Each %d takes the next value after the text, in order.',
    ],
    debug: { brief: 'The program should print `score: 10`, but it prints `score: 3`.', code: `#include <stdio.h>\n\nint main(void) {\n    int score = 10;\n    int lives = 3;\n    printf("score: %d\\n", lives);\n    return 0;\n}\n`, hint: 'Which variable does printf receive after the text?', rootCause: 'The label says score, but the value given to printf after the text is lives, so %d is replaced by 3. printf does not read the label: it only uses the values listed after the text. gcc -Wall gives a clue: "unused variable \'score\'", because score is never read.', fix: 'printf("score: %d\\n", score);' },
    quiz: [
      { q: 'What is a variable?', options: ['A named box in memory that holds a value', 'A line of text printed by printf', 'The statement that ends main', 'A file that #include pastes in'], answer: 0, explain: 'A variable has a name and holds one value in memory. printf can print it, but the variable is the box, not the output.' },
      { q: 'What does this print?', code: `int score = 7;\nprintf("%d\\n", score);`, options: ['7', 'score', '%d', '0'], answer: 0, explain: '%d is replaced by the value of score, which is 7. The name itself is never printed.' },
      { q: 'What does this print?', code: `int a = 2;\nint b = 5;\nprintf("%d %d\\n", b, a);`, options: ['5 2', '2 5', 'b a', '7'], answer: 0, explain: 'The first %d takes the first value listed (b, which is 5), the second %d takes a (2).' },
    ],
    practical: { task: 'Change the program so score starts at 25 and run it. What does the first line print?', accept: ['score: 25', 'score:25'], hint: 'Edit only the number in int score = 10;.', explain: 'Both printf lines read the box, so both now show 25; the first line is score: 25.' },
  }),

  L({
    id: 'm3-vars.2', title: 'Declaration',
    summary: 'A declaration gives a variable its type and name before it is used.',
    prerequisites: ['m3-vars.1'],
    intro: [
      'A **declaration** creates a variable: it gives the box a **type** and a name. `int lives;` reads "make a box for one whole number and call it lives". Like every statement, it ends with a semicolon.',
      'A declaration alone puts no known value in the box. To store one, write the name, `=`, the value and `;`: `lives = 3;`. In C, `=` means "store the value on the right into the variable on the left"; it is not the "equals" of mathematics.',
      'A variable must be declared above the first line that uses it. Several variables of the same type can be declared in one statement: `int width, height;`.',
    ],
    terms: [
      { term: 'Declaration', meaning: 'A statement that introduces a variable\'s type and name: int lives;' },
      { term: 'Type', meaning: 'What kind of value a variable holds. int means a whole number (m3-vars.6 says more).' },
      { term: 'Identifier', meaning: 'The name you give a variable, such as lives.' },
      { term: 'Assignment', meaning: 'Storing a value into a variable that already exists, with =: lives = 3;' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int lives;                  // declaration: type int, name lives\n    lives = 3;                  // store a first value in the box\n    printf("lives: %d\\n", lives);\n    return 0;\n}\n`, note: 'The printf line is the output shell from m3-vars.1: it prints the label, and %d becomes the value of lives. Step the first line: lives exists but has no value yet (the Variables panel shows "?"). The next step stores 3, and only then does printf read it.' },
    internals: [
      'A declaration inside main is not an action that runs: the space for all of main\'s variables is set aside when main starts. The declaration tells the compiler which name and type to use from that line on.',
      'Until something is stored, the box holds whatever bytes were already in that memory. Its value is **indeterminate**, and reading it is a bug. m3-vars.3 shows the habit that avoids this.',
      'gcc reads the file from top to bottom. If a line uses lives above its declaration, gcc stops with "error: \'lives\' undeclared (first use in this function)".',
    ],
    experiments: [
      'Example 1: `int coins;` then `coins = 50;` then `printf("%d\\n", coins);` prints `50`. The declaration makes the box; the assignment fills it.',
      'Example 2: `int width, height;` declares two int variables in one statement. After `width = 4;` and `height = 2;`, `printf("%d x %d\\n", width, height);` prints `4 x 2`.',
      'Example 3: `lives = 3;` written above `int lives;` prints nothing at all: the program does not compile. gcc reports "\'lives\' undeclared", because the name does not exist until its declaration line.',
    ],
    debug: { brief: 'Challenge (compiler warning): this program runs and prints `lives: 3`, but `gcc -Wall` prints a warning. Which line does it complain about, and why?', code: `#include <stdio.h>\n\nint main(void) {\n    int lives;\n    int coins;\n    lives = 3;\n    printf("lives: %d\\n", lives);\n    return 0;\n}\n`, hint: 'Look for a variable that is declared and then never used.', rootCause: 'coins is declared on line 5 but never given a value or read. gcc -Wall reports "warning: unused variable \'coins\' [-Wunused-variable]". It is a warning, not an error, but it usually means a forgotten line or a leftover name.', fix: 'Delete int coins;, or use it: coins = 50; and print it.' },
    quiz: [
      { q: 'Which line is a declaration only?', options: ['int lives;', 'lives = 3;', 'printf("%d\\n", lives);', 'return 0;'], answer: 0, explain: 'int lives; gives a type and a name and nothing else. lives = 3; is an assignment to a variable that already exists.' },
      { q: 'What does `lives = 3;` do in C?', options: ['Stores 3 into the variable lives', 'Checks whether lives equals 3', 'Declares a new variable called lives', 'Prints 3'], answer: 0, explain: 'A single = is assignment: the value on the right is stored into the variable on the left.' },
      { q: 'What does this print?', code: `int a, b;\na = 1;\nb = 2;\nprintf("%d%d\\n", a, b);`, options: ['12', '3', '1 2', 'ab'], answer: 0, explain: 'There is no space between the two %d in the text, so the values 1 and 2 are printed side by side: 12.' },
      { q: 'What does gcc do with these two lines inside main?', code: `count = 5;\nint count;`, options: ['Stops with an error: count is undeclared on the first line', 'Compiles them; count holds 5', 'Moves the declaration up automatically', 'Warns, then runs normally'], answer: 0, explain: 'A name can be used only below its declaration. gcc reports "\'count\' undeclared (first use in this function)".' },
    ],
    practical: { task: 'Below the printf line, declare int coins;, store 50 in it, and print it with printf("coins: %d\\n", coins);. What is the second line of output?', accept: ['coins: 50', 'coins:50'], hint: 'Declare, then assign, then print: three new lines.', explain: 'The new box coins holds 50, so the second line is coins: 50.' },
  }),

  L({
    id: 'm3-vars.3', title: 'Initialization',
    summary: 'Initialization gives a variable its first value in the same statement that declares it.',
    prerequisites: ['m3-vars.2'],
    intro: [
      '**Initialization** gives a variable its first value in the statement that declares it: `int lives = 3;`. It does the job of `int lives;` and `lives = 3;` in one line. The value after `=` is the **initializer**.',
      'Initializing is the safest habit. A variable declared inside a function without a value holds leftover bytes: its value is **indeterminate**. It is not 0, and reading it is a bug that can give different results on different runs.',
      'An initializer can be another variable that already has a value: `int start = lives;` copies the value 3 into a new, separate box.',
    ],
    terms: [
      { term: 'Initialization', meaning: 'Giving a variable its first value as part of its declaration: int lives = 3;' },
      { term: 'Initializer', meaning: 'The value after = in a declaration.' },
      { term: 'Indeterminate value', meaning: 'The unpredictable contents of a variable that was never given a value. Reading it is a bug.' },
      { term: 'Local variable', meaning: 'A variable declared inside a function, such as main.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int lives = 3;              // declare and initialize\n    int coins = 50;\n    int start = lives;          // initialized from another variable\n    printf("lives: %d\\n", lives);\n    printf("coins: %d\\n", coins);\n    printf("start: %d\\n", start);\n    return 0;\n}\n`, note: 'The three printf lines are the output shell: label, then %d replaced by the value. The new idea is in the three declarations: each variable has its value from the moment it exists, so there is never a "?" to read. start receives a copy of lives\' value, 3.' },
    internals: [
      'For a local variable, the initializer is stored each time execution reaches the declaration. Without optimization, gcc on x86-64 compiles int lives = 3; to one instruction that writes 3 into lives\' place in the stack frame.',
      'Variables declared outside every function (globals, met in m3-scope) start at 0 when they have no initializer. Local variables do not: nothing is written into them.',
      'gcc -Wall can warn "\'x\' is used uninitialized", but it does not catch every case. Initializing every variable is a better defence than relying on the warning.',
    ],
    experiments: [
      'Example 1: `int lives = 3;` then `printf("%d\\n", lives);` prints `3`. The variable is declared and given its value in one statement.',
      'Example 2: `int a = 5;` then `int b = a;` then `printf("%d %d\\n", a, b);` prints `5 5`. b is initialized with a copy of a\'s value.',
      'Example 3: `int x = 1, y = 2;` initializes two variables in one statement; `printf("%d %d\\n", x, y);` prints `1 2`. Watch out: `int x, y = 2;` initializes only y. x is left indeterminate.',
    ],
    debug: { brief: 'Challenge (uninitialized variable): the program is meant to print `total: 0`, but the number it prints cannot be trusted. Step it and look at total before the printf line.', code: `#include <stdio.h>\n\nint main(void) {\n    int total;\n    printf("total: %d\\n", total);\n    return 0;\n}\n`, hint: 'What value was ever stored in total?', rootCause: 'total is declared without an initializer, so printf reads an indeterminate value. The simulator warns that total is read before it was given a value; gcc -Wall warns "\'total\' is used uninitialized".', fix: 'int total = 0;' },
    quiz: [
      { q: 'Which line declares AND initializes a variable?', options: ['int lives = 3;', 'int lives;', 'lives = 3;', 'printf("%d\\n", lives);'], answer: 0, explain: 'Only int lives = 3; gives the type, the name and the first value in one statement.' },
      { q: 'What does this print?', code: `int total;\nprintf("%d\\n", total);`, options: ['Nothing predictable: total is indeterminate, so reading it is a bug', '0, because new variables start at zero', '1', 'It does not compile'], answer: 0, explain: 'A local variable without an initializer holds whatever bytes were already in that memory. It compiles (gcc -Wall warns), but the value is indeterminate.' },
      { q: 'What does this print?', code: `int a = 4;\nint b = a;\nprintf("%d %d\\n", a, b);`, options: ['4 4', '4 0', '0 4', 'a a'], answer: 0, explain: 'b is initialized with a copy of a\'s value, 4.' },
      { q: 'After `int x, y = 2;`, which variables have a known value?', options: ['Only y', 'Both: x and y are 2', 'Only x', 'Neither'], answer: 0, explain: 'Each variable in the list has its own initializer. Only y has one; x is indeterminate.' },
    ],
    practical: { task: 'Change the initializer of lives to 7 (leave int start = lives; as it is) and run. What does the third line print?', accept: ['start: 7', 'start:7'], hint: 'start copies whatever lives holds when start is created.', explain: 'start is initialized from lives, which now holds 7.' },
  }),

  L({
    id: 'm3-vars.4', title: 'Updating a value',
    summary: 'Assignment replaces a variable\'s value, and the right side is worked out before the store.',
    prerequisites: ['m3-vars.3'],
    intro: [
      'A variable can change while the program runs. **Assignment** stores a new value into a variable that already exists: `score = 25;`. The old value is **overwritten**: it is gone, and nothing remembers it.',
      'The right side of `=` is worked out first, then the result is stored on the left. So `score = score + 5;` reads the current score, adds 5, and stores the sum back into score. It is an instruction, not an equation.',
      'Assigning from another variable copies the value at that moment. After `best = score;`, changing score later does not change best.',
    ],
    terms: [
      { term: 'Assignment', meaning: 'Storing a new value into an existing variable: score = 25;' },
      { term: 'Overwrite', meaning: 'Replace a stored value; the old one is lost.' },
      { term: 'Expression', meaning: 'Something C works out to a value, such as 25, score or score + 5.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int score = 10;\n    printf("start: %d\\n", score);\n    score = 25;                 // overwrite with a new value\n    printf("after: %d\\n", score);\n    score = score + 5;          // read 25, add 5, store 30\n    printf("bonus: %d\\n", score);\n    return 0;\n}\n`, note: 'The printf lines are the output shell; they are the same line with different labels. Each one prints score as it is at that moment. The new idea is the two assignments: step them and watch score in the Variables panel change from 10 to 25 to 30.' },
    internals: [
      'A variable holds exactly one value at a time. When 25 is stored, the bits that meant 10 are replaced; nothing keeps a history.',
      'Order matters: in score = score + 5; the right side is computed with the current value (25) before anything is stored, so the result is 30.',
      'A printf shows the value at the moment it runs. Moving a printf above or below an assignment changes what it prints.',
    ],
    experiments: [
      'Example 1: `int n = 1;` then `n = 8;` then `printf("%d\\n", n);` prints `8`. The 1 is overwritten.',
      'Example 2: `int n = 1;` then `n = n + 1;` twice, then `printf("%d\\n", n);` prints `3`. Each line reads the current value and stores one more.',
      'Example 3: `int a = 5;` then `int b = a;` then `a = 9;` then `printf("%d %d\\n", a, b);` prints `9 5`. b received a copy of 5; assigning to a later does not touch b.',
    ],
    debug: { brief: 'The program should print `start: 10` and then `bonus: 15`, but it prints 15 on both lines.', code: `#include <stdio.h>\n\nint main(void) {\n    int score = 10;\n    score = score + 5;\n    printf("start: %d\\n", score);\n    printf("bonus: %d\\n", score);\n    return 0;\n}\n`, hint: 'What does score hold when the first printf runs?', rootCause: 'The update on line 5 runs before the first printf, so both printf lines read the new value 15. printf shows the value at the moment it runs.', fix: 'Move score = score + 5; between the two printf lines.' },
    quiz: [
      { q: 'What does this print?', code: `int x = 2;\nx = 7;\nprintf("%d\\n", x);`, options: ['7', '2', '9', '2 7'], answer: 0, explain: 'x = 7; overwrites the 2. A variable holds one value at a time.' },
      { q: 'What does this print?', code: `int x = 4;\nx = x + 3;\nprintf("%d\\n", x);`, options: ['7', '4', '3', 'It does not compile: x cannot equal x + 3'], answer: 0, explain: 'The right side uses the current x (4) to compute 7, which is then stored into x. = is an instruction, not an equation.' },
      { q: 'What does this print?', code: `int a = 1;\nint b = 2;\na = b;\nb = a;\nprintf("%d %d\\n", a, b);`, options: ['2 2', '2 1', '1 2', '1 1'], answer: 0, explain: 'a = b; stores 2 into a, so the 1 is lost. b = a; then copies that 2 back into b. Swapping two variables needs a third one to hold a value.' },
    ],
    practical: { task: 'In the program, change score = score + 5; to score = score + 100; and run. What does the last line print?', accept: ['bonus: 125', 'bonus:125'], hint: 'score is 25 when that line runs.', explain: '25 + 100 = 125 is stored into score, and the last printf shows it.' },
  }),

  L({
    id: 'm3-vars.5', title: 'Naming rules',
    summary: 'Identifiers use letters, digits and underscores, cannot start with a digit or be a keyword, and are case-sensitive.',
    prerequisites: ['m3-vars.4'],
    intro: [
      'A variable\'s name is an **identifier**. C allows letters (a–z, A–Z), digits (0–9) and the underscore `_`. The first character must not be a digit, and spaces, hyphens and other symbols are not allowed.',
      'A name cannot be a **keyword**, a word C reserves for itself, such as `int`, `return`, `if` or `while`. C is also **case-sensitive**: `score`, `Score` and `SCORE` are three different names.',
      'Within the rules, choose names that say what the value means: `lives_left` is clearer than `x`. Avoid names that start with an underscore followed by a capital letter or a second underscore (`_Total`, `__count`): C reserves those for the compiler and the library.',
    ],
    terms: [
      { term: 'Identifier', meaning: 'A name you choose for a variable (and later for functions and other things).' },
      { term: 'Keyword', meaning: 'A word reserved by C, such as int, char, return, if, while. It cannot be used as a name.' },
      { term: 'Case-sensitive', meaning: 'Capital and small letters count as different: total and Total are different names.' },
      { term: 'snake_case', meaning: 'Words joined by underscores, a common C naming style: max_speed.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int lives_left = 3;         // letters and _\n    int level2 = 7;             // a digit, but not first\n    int Level2 = 8;             // capital L: a different name\n    printf("lives_left: %d\\n", lives_left);\n    printf("level2: %d\\n", level2);\n    printf("Level2: %d\\n", Level2);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. The new idea is in the names: all three are valid, and level2 and Level2 are two separate variables because C is case-sensitive. The Variables panel lists both.' },
    internals: [
      'The rules are checked when gcc reads the source, before any code runs. 2fast is not even read as a name: gcc sees the number 2 followed by letters and reports "invalid suffix "fast" on integer constant".',
      'Names exist only in the source. The machine code refers to memory positions, so a long descriptive name costs nothing when the program runs.',
      'C17 guarantees that at least the first 63 characters of a local name are significant; gcc compares names in full.',
    ],
    experiments: [
      'Example 1: `int max_speed = 120;` is valid: letters and underscores. `printf("%d\\n", max_speed);` prints `120`.',
      'Example 2: `int total = 1;` and `int Total = 2;` are two different variables. `printf("%d %d\\n", total, Total);` prints `1 2`.',
      'Example 3: `int my-score = 5;` does not compile. The hyphen is the minus sign, so gcc reads my, then minus, then score, and reports "expected \'=\', \',\', \';\', \'asm\' or \'__attribute__\' before \'-\' token". Write my_score instead.',
    ],
    debug: { brief: 'The program should print `total: 5`, but it prints `total: 0`.', code: `#include <stdio.h>\n\nint main(void) {\n    int Total = 0;\n    int total = 0;\n    Total = 5;\n    printf("total: %d\\n", total);\n    return 0;\n}\n`, hint: 'Compare the name on line 6 with the name on line 7, letter by letter.', rootCause: 'C is case-sensitive: Total and total are two separate variables. Line 6 stores 5 into Total; line 7 prints total, which is still 0. gcc -Wall hints at it: "variable \'Total\' set but not used".', fix: 'Use one name: delete int Total = 0; and write total = 5;' },
    quiz: [
      { q: 'Which identifier is valid?', options: ['count_2', '2count', 'int', 'my-count'], answer: 0, explain: 'Names cannot start with a digit, be a keyword, or contain -. count_2 uses only letters, a digit (not first) and _.' },
      { q: 'Which of these is a keyword, so it cannot be a variable name?', options: ['return', 'Return', 'total', 'main'], answer: 0, explain: 'return is a keyword. Return is a different (valid) name because C is case-sensitive, and main is an ordinary identifier, not a keyword.' },
      { q: 'What does this print?', code: `int score = 1;\nint Score = 2;\nprintf("%d\\n", score);`, options: ['1', '2', 'It does not compile: score is declared twice', '3'], answer: 0, explain: 'score and Score are different variables. The printf names score, which holds 1.' },
      { q: 'Why does `int 2fast = 1;` fail to compile?', options: ['An identifier must not start with a digit', '2fast is a keyword', 'Names must be written in capitals', 'An int cannot hold 1'], answer: 0, explain: 'A digit is allowed in a name, but not as its first character.' },
    ],
    practical: { task: 'Which of these names is NOT valid in C: player1, _tmp, 1player, PLAYER? Type it.', accept: ['1player'], hint: 'Check the first character of each.', explain: '1player starts with a digit. The others use only letters, digits and _, with no digit first.' },
  }),

  L({
    id: 'm3-vars.6', title: 'What is a type',
    summary: 'A type says what kind of value a variable holds, how much memory it uses and how it is printed.',
    prerequisites: ['m3-vars.5'],
    intro: [
      'A **type** tells the compiler what kind of value a variable holds and how much memory to set aside for it. `int` holds whole numbers; `char` holds one character, such as `\'A\'`; `double` holds numbers with a fractional part, such as 2.75.',
      'The type is fixed when the variable is declared and never changes. It also decides how printf must print the value: `%d` for an int, `%c` for a char.',
      'Why it matters: memory only holds bits. The type is what tells the program to treat them as a whole number, a letter or a fraction. The next three lessons look at integer, floating and character types one at a time.',
    ],
    terms: [
      { term: 'Type', meaning: 'What kind of value a variable holds, which fixes its size and how it is used.' },
      { term: 'int', meaning: 'A whole number, such as 12 or -3.' },
      { term: 'char', meaning: 'One character, written in single quotes: \'A\'.' },
      { term: 'double', meaning: 'A number that can have a fractional part, such as 2.75 (m3-vars.8).' },
      { term: 'Format specifier', meaning: 'The %-code in printf that says how to print the next value: %d for int, %c for char.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int apples = 12;            // a whole number\n    char initial = 'A';         // one character, in single quotes\n    printf("apples: %d\\n", apples);\n    printf("initial: %c\\n", initial);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. %d prints an int as a number; %c (new here) prints a char as the character itself. The new idea is that the two variables have different types, int and char, and each is printed with the specifier that matches its type.' },
    internals: [
      'Types exist when compiling. gcc uses them to choose the size of each variable and the machine instructions that work on it; the running program does not store a type label next to the value.',
      'On x86-64 Linux with gcc, a char takes 1 byte, an int 4 bytes and a double 8 bytes. A **byte** is a group of 8 bits. m3-vars.12 shows how to measure these sizes yourself.',
      'Storing a value of a different kind converts it. int price = 2.75; stores 2: the fraction is dropped. gcc compiles that without a warning under -Wall -Wextra; adding -Wconversion makes it warn.',
    ],
    experiments: [
      'Example 1: `int count = 3;` then `printf("%d\\n", count);` prints `3`. An int holds a whole number and is printed with %d.',
      'Example 2: `char letter = \'x\';` then `printf("%c\\n", letter);` prints `x`. A char holds one character, and %c prints it as that character.',
      'Example 3: `int price = 2.75;` then `printf("%d\\n", price);` prints `2`. An int cannot hold a fraction, so .75 is dropped. A floating type (m3-vars.8) keeps it.',
    ],
    debug: { brief: 'The program should show a temperature of 21.5, but it prints `temperature: 21`.', code: `#include <stdio.h>\n\nint main(void) {\n    int temperature = 21.5;\n    printf("temperature: %d\\n", temperature);\n    return 0;\n}\n`, hint: 'What kind of value can an int hold?', rootCause: 'temperature has type int, which holds only whole numbers. The initializer 21.5 is converted to int, which drops the fraction and stores 21. gcc -Wall -Wextra does not warn; -Wconversion does.', fix: 'Use a floating type: double temperature = 21.5; and print it with %f, which m3-vars.8 teaches.' },
    quiz: [
      { q: 'Which type fits the number of students in a class?', options: ['int', 'char', 'double', 'None: numbers need no type'], answer: 0, explain: 'A count is a whole number, so int fits. Every C variable must have a type.' },
      { q: 'What does a variable\'s type decide?', options: ['What kind of value it holds and how much memory it uses', 'The name of the variable', 'Where in the file it must be declared', 'The order in which printf prints values'], answer: 0, explain: 'The type fixes the kind of value and the size; the name is chosen separately.' },
      { q: 'What does this print?', code: `int price = 2.75;\nprintf("%d\\n", price);`, options: ['2', '2.75', '3', 'It does not compile'], answer: 0, explain: 'Converting 2.75 to int drops the fraction (it does not round), so price holds 2.' },
      { q: 'Which declaration stores one letter?', options: ['char c = \'A\';', 'int c = A;', 'double c = A;', 'char c = A;'], answer: 0, explain: 'A character constant is written in single quotes. Without quotes, A would be read as the name of a variable.' },
    ],
    practical: { task: 'Which printf format specifier prints a char as a character?', accept: ['%c', 'c'], hint: 'Look at the second printf line of the program.', explain: '%c prints a char as the character it holds; %d would print its number (m3-vars.9).' },
  }),

  L({
    id: 'm3-vars.7', title: 'Integer types',
    summary: 'short, int, long and their unsigned forms hold whole numbers in different sizes and ranges.',
    prerequisites: ['m3-vars.6'],
    intro: [
      'C has several **integer types**, all for whole numbers. They differ in size, and so in their **range**, the smallest to largest value they can hold. On x86-64 Linux with gcc: `short` is 2 bytes (−32768 to 32767), `int` is 4 bytes (−2147483648 to 2147483647), `long` is 8 bytes (about ±9.2 × 10^18).',
      'Each one is **signed** by default (negative and positive values). Written with `unsigned` in front it holds only zero and positive values, up to about twice as high: `unsigned int` holds 0 to 4294967295, and `unsigned char` (1 byte) holds 0 to 255.',
      'Use `int` for everyday counting. Choose `long` when a value can pass about 2 billion. Each type has its own printf specifier: `%d` for int (and short), `%ld` for long, `%u` for unsigned int.',
    ],
    terms: [
      { term: 'Bit', meaning: 'One binary digit, 0 or 1.' },
      { term: 'Byte', meaning: '8 bits. Type sizes are counted in bytes.' },
      { term: 'Integer type', meaning: 'A type for whole numbers: char, short, int, long, long long.' },
      { term: 'Range', meaning: 'The smallest to largest value a type can hold.' },
      { term: 'Signed / unsigned', meaning: 'Signed types hold negative and positive values; unsigned types hold only 0 and positive values.' },
    ],
    lab: { id: 'bits', props: { width: 8 }, caption: 'Each type is a fixed number of bits. Press "all 1s" to see the largest unsigned value of a width: 8 bits (unsigned char) reach 255, 16 bits (unsigned short) 65535. The "Signed" row shows the signed reading of the same bits. Ignore the hex and octal rows for now.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    short year = 2025;\n    int population = 2000000000;        // 2 billion fits in int\n    long distance = 5000000000;         // 5 billion needs long\n    unsigned int big_count = 4000000000; // 0 to 4294967295\n    printf("year: %d\\n", year);\n    printf("population: %d\\n", population);\n    printf("distance: %ld\\n", distance);\n    printf("big_count: %u\\n", big_count);\n    return 0;\n}\n`, note: 'The output shell is prefilled with the specifier that matches each type: %d for short and int, %ld (the l means long) for long, %u for unsigned int. The new idea is the four declarations: each value is chosen to fit its type\'s range. 5000000000 is too big for an int but fits in a long.' },
    internals: [
      'A type with n bits has 2^n different bit patterns. 16 bits give 65536 patterns: unsigned short uses them for 0 to 65535, short for −32768 to 32767.',
      'The C standard only sets minimum ranges (an int must reach at least 32767). The sizes here are those of x86-64 Linux with gcc, where int is 32 bits and long 64 bits. On 64-bit Windows, long is only 4 bytes.',
      'A whole-number constant too big for int, such as 5000000000, automatically gets a larger type (long on x86-64 Linux), so long distance = 5000000000; stores it exactly.',
      'Going past a range: an unsigned type wraps around (255 + 1 stored in an unsigned char becomes 0), but overflowing a signed int is undefined behaviour (m3-overflow).',
    ],
    experiments: [
      'Example 1: `short s = 32767;` then `printf("%d\\n", s);` prints `32767`, the largest short on x86-64 Linux with gcc. A short given to printf is converted to int, so %d is correct.',
      'Example 2: `long big = 5000000000;` then `printf("%ld\\n", big);` prints `5000000000`. The l in %ld says "the next value is a long".',
      'Example 3: `unsigned int u = 4000000000;` then `printf("%u\\n", u);` prints `4000000000`. That is above the largest int (2147483647), but fits in an unsigned int.',
    ],
    debug: { brief: 'Challenge (compiler warning): this should print `distance: 5000000000`. gcc warns, and the program prints a different number.', code: `#include <stdio.h>\n\nint main(void) {\n    int distance = 5000000000;\n    printf("distance: %d\\n", distance);\n    return 0;\n}\n`, hint: 'What is the largest value an int can hold on x86-64 Linux?', rootCause: '5 billion does not fit in a 4-byte int (largest 2147483647). gcc keeps only the low 32 bits of the value, giving 705032704, and warns "overflow in conversion from \'long int\' to \'int\' changes value from \'5000000000\' to \'705032704\' [-Woverflow]".', fix: 'long distance = 5000000000; and print it with %ld.' },
    quiz: [
      { q: 'On x86-64 Linux with gcc, how many bytes is an int?', options: ['4', '2', '8', '1'], answer: 0, explain: 'int is 32 bits (4 bytes) there, with range −2147483648 to 2147483647.' },
      { q: 'Which type can hold 3000000000 (3 billion) on x86-64 Linux with gcc?', options: ['long', 'short', 'int', 'char'], answer: 0, explain: '3 billion is above the largest int, 2147483647. A long (8 bytes) holds it easily.' },
      { q: 'What range does an unsigned char hold on x86-64 Linux with gcc?', options: ['0 to 255', '−128 to 127', '0 to 65535', '−255 to 255'], answer: 0, explain: '8 bits give 256 patterns; unsigned uses them all for 0 to 255.' },
      { q: 'Which printf specifier matches a long?', options: ['%ld', '%d', '%u', '%c'], answer: 0, explain: '%ld means "the next value is a long". %d is for int and %u for unsigned int.' },
    ],
    practical: { task: 'What is the largest value a short can hold on x86-64 Linux with gcc?', accept: ['32767'], hint: 'A short is 16 bits, and about half of its 65536 bit patterns are used for negative values.', explain: 'A signed 16-bit short holds −32768 to 32767.' },
  }),

  L({
    id: 'm3-vars.8', title: 'Floating types',
    summary: 'float and double hold numbers with fractions, printed with %f, and are usually close approximations.',
    prerequisites: ['m3-vars.7'],
    intro: [
      '**Floating-point** types hold numbers with a fractional part, such as 2.75 or −0.5. C has `float` (4 bytes on x86-64), `double` (8 bytes) and `long double`. Use `double` unless you have a reason not to: it keeps about 15–16 significant decimal digits, a float only about 6–7.',
      'A number written with a decimal point, such as `2.75`, is a double constant. printf prints a double with `%f`, which shows 6 digits after the point: 2.75 prints as `2.750000`. `%.2f` prints exactly 2 digits after the point: `2.75`.',
      'Floating values are stored in binary, so many decimal fractions are not exact. 0.1 is stored as the nearest double, which is slightly more than 0.1; printing only a few digits hides the tiny difference.',
    ],
    terms: [
      { term: 'Floating-point', meaning: 'A number stored as binary digits plus an exponent, so it can have a fractional part.' },
      { term: 'double', meaning: 'The usual floating type: 8 bytes, about 15–16 significant decimal digits.' },
      { term: 'float', meaning: 'A smaller floating type: 4 bytes, about 6–7 significant digits.' },
      { term: '%f / %.2f', meaning: 'printf specifiers for a floating value: 6 digits after the point, or the number given after the dot.' },
      { term: 'Significant digits', meaning: 'The digits of a number that carry its value, counted from the first non-zero digit.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    double price = 2.75;\n    double temperature = -3.5;\n    printf("price: %f\\n", price);\n    printf("price: %.2f\\n", price);\n    printf("temperature: %.1f\\n", temperature);\n    return 0;\n}\n`, note: 'The output shell is prefilled: %f prints a double with 6 digits after the point, and %.2f and %.1f print 2 and 1 digits. The new idea is the type double, which keeps the fractional part that an int would drop.' },
    internals: [
      'On x86-64 a double uses the IEEE 754 binary64 format: 1 sign bit, 11 exponent bits and 52 fraction bits. A float is binary32: 1, 8 and 23 bits. m1-float shows the layout.',
      'When a float is given to printf it is converted to double, so %f works for both float and double.',
      '2.75 and −3.5 are exact in binary (2 + 1/2 + 1/4 and −(3 + 1/2)), so this program\'s output has no rounding surprise. 0.1 has no exact binary form.',
    ],
    experiments: [
      'Example 1: `double half = 0.5;` then `printf("%f\\n", half);` prints `0.500000`. %f always shows 6 digits after the point.',
      'Example 2: `float f = 1.25f;` then `printf("%.2f\\n", f);` prints `1.25`. The f at the end makes the constant a float; 1.25 is exact in binary (1 + 1/4).',
      'Example 3: `double d = 0.1;` then `printf("%.20f\\n", d);` prints `0.10000000000000000555`. 0.1 has no exact binary form, so d holds the closest double.',
    ],
    debug: { brief: 'The program should print `population: 123456789`, but it prints `population: 123456792`.', code: `#include <stdio.h>\n\nint main(void) {\n    float population = 123456789;\n    printf("population: %.0f\\n", population);\n    return 0;\n}\n`, hint: 'How many significant digits does a float keep?', rootCause: 'A float keeps about 7 significant digits (24 binary digits). 123456789 needs 9, so it is stored as the nearest float, 123456792. gcc -Wall -Wextra does not warn; -Wconversion does.', fix: 'double population = 123456789; (a double holds every whole number up to 2^53 exactly), or use an integer type such as int.' },
    quiz: [
      { q: 'What does this print?', code: `double x = 1.5;\nprintf("%f\\n", x);`, options: ['1.500000', '1.5', '1', '1.50'], answer: 0, explain: '%f prints 6 digits after the decimal point.' },
      { q: 'What does this print?', code: `double pi = 3.14159;\nprintf("%.2f\\n", pi);`, options: ['3.14', '3.14159', '3.141590', '3.15'], answer: 0, explain: '%.2f rounds to 2 digits after the point: 3.14159 becomes 3.14.' },
      { q: 'About how many significant decimal digits does a double keep?', options: ['15 to 16', '6 to 7', '2', 'As many as you write'], answer: 0, explain: 'binary64 has 53 binary digits of precision, which is about 15–16 decimal digits. A float keeps about 6–7.' },
      { q: 'Is 0.1 stored exactly in a double?', options: ['No: it is stored as the nearest binary value, slightly more than 0.1', 'Yes, always', 'Only when printed with %f', 'Only in a float'], answer: 0, explain: '0.1 is a repeating fraction in binary, like 1/3 in decimal. The nearest double is 0.1000000000000000055511151231257827…' },
    ],
    practical: { task: 'Change price to 9.5 and run. What does the second line print?', accept: ['price: 9.50', 'price:9.50'], hint: 'The second line uses %.2f.', explain: '%.2f prints exactly two digits after the point: 9.50.' },
  }),

  L({
    id: 'm3-vars.9', title: 'Characters',
    summary: 'A char stores a character as its numeric code: %c prints the character and %d prints the code.',
    prerequisites: ['m3-vars.8'],
    intro: [
      'A `char` holds one character: a letter, a digit or a punctuation mark. A **character constant** is written in single quotes: `\'A\'`, `\'7\'`, `\'?\'`. Double quotes, `"A"`, make a string instead, which is a different thing (m3-strings).',
      'Inside the computer a character is a small number, its **character code**. In ASCII, `\'A\'` is 65, `\'B\'` is 66, `\'a\'` is 97, and the digit `\'7\'` is 55, not 7. A char variable stores that number in 1 byte.',
      'printf decides how to show it: `%c` prints the character, `%d` prints its code. Same box, two views.',
    ],
    terms: [
      { term: 'char', meaning: 'The 1-byte type that holds one character code.' },
      { term: 'Character constant', meaning: 'A character in single quotes, such as \'A\'. Its value is the character\'s code.' },
      { term: 'ASCII', meaning: 'The standard table of codes for English letters, digits and symbols (0 to 127).' },
      { term: 'Character code', meaning: 'The number that stands for a character: \'A\' is 65 in ASCII.' },
    ],
    lab: { id: 'text', caption: 'Delete the text in the box and type a few letters and digits. Read the "char" and "decimal" columns: the decimal number is exactly what a char variable stores. You can ignore the other columns for now.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    char letter = 'A';\n    char digit = '7';\n    printf("letter: %c\\n", letter);\n    printf("code: %d\\n", letter);\n    printf("digit: %c\\n", digit);\n    printf("code: %d\\n", digit);\n    return 0;\n}\n`, note: 'The output shell prints each variable twice: %c shows the character, %d shows the number stored in the byte. The new idea is that a char is a number: letter holds 65 and digit holds 55, the ASCII code of the character 7.' },
    internals: [
      'A char is 1 byte. On x86-64 Linux with gcc, plain char is signed (−128 to 127); on 64-bit ARM Linux it is unsigned (0 to 255). ASCII codes 0 to 127 fit either way.',
      '\'A\' and 65 are the same value to the compiler: char letter = 65; stores exactly the same byte as char letter = \'A\';.',
      'A char given to printf is converted to int, which is why %d can print its code.',
    ],
    experiments: [
      'Example 1: `char c = \'B\';` then `printf("%c %d\\n", c, c);` prints `B 66`. The same variable, printed as a character and as a number.',
      'Example 2: `char c = 97;` then `printf("%c\\n", c);` prints `a`. 97 is the ASCII code of lowercase a.',
      'Example 3: `char d = \'0\';` then `printf("%d\\n", d);` prints `48`. The character 0 has code 48; it is not the number 0.',
    ],
    debug: { brief: 'The program should print `digit as number: 5`, but it prints `digit as number: 53`.', code: `#include <stdio.h>\n\nint main(void) {\n    char digit = '5';\n    printf("digit as number: %d\\n", digit);\n    return 0;\n}\n`, hint: 'What number is stored for the character \'5\'?', rootCause: '\'5\' is the character five, whose ASCII code is 53. %d prints the stored code, not the digit it looks like.', fix: 'Store the number itself, int digit = 5;, or print the character with %c.' },
    quiz: [
      { q: 'What does this print?', code: `char c = 'C';\nprintf("%d\\n", c);`, options: ['67', 'C', '3', '99'], answer: 0, explain: '\'A\' is 65, so \'C\' is 67. %d prints the code. (99 is lowercase c.)' },
      { q: 'What does this print?', code: `char c = 72;\nprintf("%c\\n", c);`, options: ['H', '72', '7', 'h'], answer: 0, explain: '72 is the ASCII code of capital H, and %c prints the character.' },
      { q: 'Which of these is a character constant?', options: ['\'x\'', '"x"', 'x', '(x)'], answer: 0, explain: 'Single quotes make a character constant. "x" is a string, and plain x is a name.' },
      { q: 'What does this print?', code: `char d = '9';\nprintf("%d\\n", d);`, options: ['57', '9', '0', 'It does not compile'], answer: 0, explain: 'Digit characters start at \'0\' = 48, so \'9\' is 57.' },
    ],
    practical: { task: 'Change letter to \'a\' (lowercase) and run. What does the second line print?', accept: ['code: 97', 'code:97'], hint: 'Lowercase letters have different codes from capitals.', explain: 'The ASCII code of a is 97, 32 more than A.' },
  }),

  L({
    id: 'm3-vars.10', title: 'Constants',
    summary: 'Literals are fixed values in the code, and const makes a named variable read-only.',
    prerequisites: ['m3-vars.9'],
    intro: [
      'A **constant** is a value that does not change while the program runs. You have used **literal** constants already: `3`, `2.75` and `\'A\'` are values written directly in the code.',
      'Writing `const` before the type makes a variable **read-only**: `const int max_lives = 5;`. It must get its value in the declaration, and any later line that assigns to it is a compile error.',
      'Give a fixed value a name when it has a meaning: `const int days_per_week = 7;` explains itself, and if the value ever needs to change you edit one line.',
    ],
    terms: [
      { term: 'Constant', meaning: 'A value that does not change while the program runs.' },
      { term: 'Literal', meaning: 'A value written directly in the code: 42, 2.75, \'A\'.' },
      { term: 'const', meaning: 'A qualifier: the variable cannot be assigned after its initialization.' },
      { term: 'Read-only', meaning: 'Can be read but not changed.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    const int max_lives = 5;    // read-only after this line\n    int lives = 3;\n    printf("lives: %d\\n", lives);\n    printf("max: %d\\n", max_lives);\n    lives = max_lives;          // reading a const is fine\n    printf("lives: %d\\n", lives);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. The new idea is const: max_lives is initialized once and then only read. Copying it into lives is allowed, because that changes lives, not max_lives.' },
    internals: [
      'const is checked by the compiler. max_lives = 6; is rejected with "error: assignment of read-only variable \'max_lives\'". Nothing extra runs when the program runs.',
      'A const local variable still has its own place in memory, like any variable (unless the optimizer removes it). The compiler only refuses assignments to it.',
      'Another way to name a constant is #define MAX_LIVES 5. That is not a variable: the preprocessor (the same step that handles #include) replaces the name with the text 5 before compiling.',
    ],
    experiments: [
      'Example 1: `const int days = 7;` then `printf("%d\\n", days);` prints `7`. Reading a const works like reading any variable.',
      'Example 2: `const double pi = 3.14159;` then `printf("%.2f\\n", pi);` prints `3.14`. const works with any type.',
      'Example 3: `#define MAX_LIVES 5` near the top of the file, then `printf("%d\\n", MAX_LIVES);` prints `5`. The preprocessor swaps MAX_LIVES for 5 before compiling. By convention such names are written in capitals.',
    ],
    debug: { brief: 'Challenge (compile error): gcc refuses to compile this program. Which line is wrong, and what does the error say?', code: `#include <stdio.h>\n\nint main(void) {\n    const int max_lives = 5;\n    max_lives = 6;\n    printf("max: %d\\n", max_lives);\n    return 0;\n}\n`, hint: 'What does const promise about max_lives?', rootCause: 'max_lives is const, so line 5 assigns to a read-only variable. gcc reports "error: assignment of read-only variable \'max_lives\'". The simulator stops at that line when it executes it.', fix: 'Delete line 5, or initialize it with the right value: const int max_lives = 6;. Drop const only if the value really must change.' },
    quiz: [
      { q: 'What does `const` mean in `const int max = 5;`?', options: ['max cannot be assigned a new value after its initialization', 'max is printed automatically', 'max can only hold the value 0', 'max is shared by every program'], answer: 0, explain: 'const makes the variable read-only: it can be read, but not assigned.' },
      { q: 'What does this print?', code: `const int a = 4;\nint b = a;\nb = 9;\nprintf("%d %d\\n", a, b);`, options: ['4 9', '9 9', 'It does not compile: b copies a const', '4 4'], answer: 0, explain: 'b is an ordinary int that received a copy of 4. Assigning to b is fine; a stays 4.' },
      { q: 'What happens with these two lines?', code: `const int limit = 10;\nlimit = 20;`, options: ['gcc stops with an error: assignment of read-only variable', 'limit becomes 20', 'The second line is skipped silently', 'The program compiles but crashes when it starts'], answer: 0, explain: 'Assigning to a const variable is a compile error; no program is produced.' },
      { q: 'Which of these is a literal?', options: ['42', 'score', 'const', 'int'], answer: 0, explain: '42 is a value written directly in the code. score is a name, and const and int are keywords.' },
    ],
    practical: { task: 'Run the program. What does the last line print?', accept: ['lives: 5', 'lives:5'], hint: 'lives = max_lives; runs before the last printf.', explain: 'lives receives a copy of max_lives, 5.' },
  }),

  L({
    id: 'm3-vars.11', title: 'Variables in memory',
    summary: 'Each variable occupies a run of bytes whose count comes from its type and whose bits encode its value.',
    prerequisites: ['m3-vars.10', 'm1-bits'],
    intro: [
      'Memory is a long row of **bytes** (8 bits each), and every byte has a number called its **address**. A variable occupies one or more neighbouring bytes; its address is the address of its first byte.',
      'The type decides how many bytes: on x86-64 Linux with gcc a char uses 1, an int 4 and a double 8. The value is stored as a bit pattern across those bytes. The int 300 is 1 × 256 + 44, so its bytes are 44, 1, 0, 0 (in hexadecimal 2C 01 00 00). x86-64 stores the lowest byte first: this is called **little-endian**.',
      'Changing a variable rewrites its bytes in place. The address stays the same; only the bit pattern changes.',
    ],
    terms: [
      { term: 'Byte', meaning: '8 bits, the smallest unit of memory that has its own address.' },
      { term: 'Address', meaning: 'The number of a byte in memory. A variable\'s address is that of its first byte.' },
      { term: 'Little-endian', meaning: 'Storing the lowest byte of a value at the lowest address, as x86-64 does.' },
      { term: 'Stack frame', meaning: 'The block of memory a running function uses for its local variables.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    char grade = 'B';           // 1 byte\n    int score = 300;            // 4 bytes: 2C 01 00 00\n    double ratio = 0.5;         // 8 bytes\n    printf("grade: %c\\n", grade);\n    printf("score: %d\\n", score);\n    printf("ratio: %.1f\\n", ratio);\n    score = 301;                // same 4 bytes, new pattern\n    printf("score: %d\\n", score);\n    return 0;\n}\n`, note: 'The printf lines are the usual output shell. Open the Memory tab and step: each variable gets a block of bytes at an address. The addresses are illustrative (a real run uses different ones), but the byte counts are those of x86-64. Watch score\'s first byte change from 2C to 2D when 301 is stored.' },
    internals: [
      'Local variables live in main\'s stack frame. gcc chooses their positions; it may reorder them or leave unused gap bytes so each one starts at an address that suits its type. On x86-64 a double starts at an address that is a multiple of 8.',
      'Real addresses change from run to run because Linux places the stack at a random position each time (address space layout randomization, ASLR). That is why this lesson shows byte counts and byte values, not addresses.',
      '0.5 as a double is the bit pattern 0x3FE0000000000000; stored lowest byte first its 8 bytes are 00 00 00 00 00 00 E0 3F.',
    ],
    experiments: [
      'Example 1: `char c = \'A\';` occupies 1 byte holding 65 (hex 41). `printf("%d\\n", c);` prints `65`, the number in that byte.',
      'Example 2: `int n = 258;` occupies 4 bytes. 258 = 1 × 256 + 2, so from the lowest address the bytes are 02 01 00 00. `printf("%d\\n", n);` prints `258`.',
      'Example 3: `int n = 1;` then `n = 256;` changes the bytes from 01 00 00 00 to 00 01 00 00: same address, same 4 bytes, new pattern. `printf("%d\\n", n);` prints `256`.',
    ],
    debug: { brief: 'The counter should reach 256, but the program prints `count: 0`.', code: `#include <stdio.h>\n\nint main(void) {\n    unsigned char count = 255;\n    count = count + 1;\n    printf("count: %d\\n", count);\n    return 0;\n}\n`, hint: 'How many bytes does count have, and what is the largest value they can hold?', rootCause: 'count is 1 byte, and 8 bits hold 0 to 255. count + 1 is worked out as the int 256 (hex 100), and storing it back keeps only the low byte, 00. For unsigned types C defines this wrap-around, so the result is always 0.', fix: 'Use a type with more bytes: int count = 255;' },
    quiz: [
      { q: 'On x86-64 Linux with gcc, how many bytes does `double ratio = 0.5;` occupy?', options: ['8', '4', '1', '2'], answer: 0, explain: 'A double is 8 bytes there, whatever value it holds.' },
      { q: 'An int holds 513. On x86-64 (lowest byte first), what are its 4 bytes, starting at the lowest address?', options: ['01 02 00 00', '00 00 02 01', '02 01 00 00', '513 0 0 0'], answer: 0, explain: '513 = 2 × 256 + 1. The lowest byte (1) comes first, then 2, then two zero bytes.' },
      { q: 'What does this print?', code: `unsigned char c = 255;\nc = c + 1;\nprintf("%d\\n", c);`, options: ['0', '256', '255', '1'], answer: 0, explain: 'One byte holds 0 to 255. 256 does not fit, and for an unsigned type C keeps the low 8 bits: 0.' },
      { q: 'Why do the addresses of variables differ between two runs of the same program on Linux?', options: ['Linux places the stack at a random position each run (ASLR)', 'The variables change type between runs', 'printf rounds addresses', 'gcc reorders the source lines each time'], answer: 0, explain: 'Address space layout randomization moves the stack (and other areas) on every run, which makes attacks harder.' },
    ],
    practical: { task: 'score holds 300, stored as the bytes 2C 01 00 00. How many bytes does score occupy?', accept: ['4', 'four'], hint: 'Count the bytes listed.', explain: 'score is an int, which is 4 bytes on x86-64 Linux with gcc.' },
  }),

  L({
    id: 'm3-vars.12', title: 'Measure with sizeof',
    summary: 'sizeof gives the size in bytes of a type or variable, as a size_t printed with %zu.',
    prerequisites: ['m3-vars.11'],
    intro: [
      '`sizeof` is an **operator** that gives the size in bytes of a type or a variable. `sizeof(int)` is 4 on x86-64 Linux with gcc. For a variable you can write `sizeof(score)` or `sizeof score`; for a type the parentheses are required.',
      'The result has type `size_t`, an unsigned integer type for sizes. printf prints a size_t with `%zu`.',
      'sizeof is worked out by the compiler from the type. It does not read the variable\'s value, so `sizeof(score)` is 4 whether score holds 0 or 2000000000.',
    ],
    terms: [
      { term: 'Operator', meaning: 'A symbol or keyword that computes a value, such as +, = or sizeof.' },
      { term: 'sizeof', meaning: 'The operator that gives the size in bytes of a type or variable.' },
      { term: 'size_t', meaning: 'The unsigned integer type of a sizeof result (unsigned long on x86-64 Linux).' },
      { term: '%zu', meaning: 'The printf specifier for a size_t.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int score = 300;\n    double ratio = 0.5;\n    printf("char: %zu\\n", sizeof(char));\n    printf("int: %zu\\n", sizeof(int));\n    printf("long: %zu\\n", sizeof(long));\n    printf("score: %zu\\n", sizeof(score));\n    printf("ratio: %zu\\n", sizeof(ratio));\n    return 0;\n}\n`, note: 'The output shell uses %zu, the specifier for a sizeof result. The new idea is sizeof itself: three lines measure types, two measure variables. The sizes match the byte counts you saw in the Memory tab in m3-vars.11.' },
    internals: [
      'sizeof(char) is 1 by definition in C. Every other size is counted in units of char.',
      'On x86-64 Linux with gcc: short 2, int 4, long 8, long long 8, float 4, double 8, long double 16 (an 80-bit value plus padding bytes).',
      'Because sizeof is worked out by the compiler, its operand is not evaluated (variable-length arrays, met much later, are the one exception): sizeof(n = 7) gives 4 and leaves n unchanged.',
    ],
    experiments: [
      'Example 1: `printf("%zu\\n", sizeof(short));` prints `2` on x86-64 Linux with gcc.',
      'Example 2: `char c = \'A\';` then `printf("%zu\\n", sizeof c);` prints `1`. Around a variable the parentheses are optional.',
      'Example 3: `int n = 0;` then `printf("%zu %d\\n", sizeof(n = 7), n);` prints `4 0`. The operand of sizeof is not evaluated, so n is never set to 7.',
    ],
    debug: { brief: 'Challenge (compiler warning): `gcc -Wall` warns about the printf line, and the simulator refuses to guess the value (it prints `size: ?`). What is wrong?', code: `#include <stdio.h>\n\nint main(void) {\n    int score = 300;\n    printf("size: %d\\n", sizeof(score));\n    return 0;\n}\n`, hint: 'What type does sizeof give, and what type does %d expect?', rootCause: 'sizeof gives a size_t (unsigned long on x86-64 Linux), but %d expects an int. gcc warns "format \'%d\' expects argument of type \'int\', but argument 2 has type \'long unsigned int\' [-Wformat=]". A mismatched specifier is undefined behaviour, even if a real run happens to print 4.', fix: 'printf("size: %zu\\n", sizeof(score));' },
    quiz: [
      { q: 'On x86-64 Linux with gcc, what does `printf("%zu\\n", sizeof(long));` print?', options: ['8', '4', '16', '2'], answer: 0, explain: 'long is 8 bytes on 64-bit Linux.' },
      { q: 'Which printf specifier matches a sizeof result?', options: ['%zu', '%d', '%c', '%f'], answer: 0, explain: 'sizeof gives a size_t, and %zu is its specifier.' },
      { q: 'On x86-64 Linux with gcc, what does this print?', code: `int n = 0;\nprintf("%zu\\n", sizeof(n));\nn = 1000000;\nprintf("%zu\\n", sizeof(n));`, options: ['4, then 4', '4, then 7', '0, then 1000000', '1, then 4'], answer: 0, explain: 'sizeof depends only on the type, int, not on the value stored.' },
      { q: 'What is sizeof(char)?', options: ['1, always, by definition', 'It depends on the character stored', '8, one per bit', '4'], answer: 0, explain: 'The C standard defines sizeof(char) as 1. Sizes are counted in chars (bytes).' },
    ],
    practical: { task: 'Add a line that prints sizeof(double) with %zu. What number does it print?', accept: ['8'], hint: 'Copy one of the printf lines and change the type.', explain: 'A double is 8 bytes on x86-64 Linux with gcc.' },
  }),
];
