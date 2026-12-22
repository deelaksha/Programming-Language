// The simulator and the playground receive the same complete C program.
export const types = ['int','unsigned int','short','unsigned short','long','unsigned long','long long','unsigned long long','signed char','unsigned char','char','_Bool','float','double','long double','int8_t','uint8_t','int16_t','uint16_t','int32_t','uint32_t','int64_t','uint64_t','size_t'];
export const comparisons = ['<','<=','==','!=','>=','>'];
export const binary = ['+','-','*','/','%',...comparisons,'&&','||','&','|','^','<<','>>'];
export const assignments = ['=','+=','-=','*=','/=','%=','&=','|=','^=','<<=','>>='];
export const unary = ['++a','a++','--a','a--','!a','~a','-a','+a','sizeof a','(double)a','(int)a'];
export const operations = [...binary,...assignments,...unary,'a ? b : c','(a, b)'];
export const forms = ['if','if / else','else if','nested if','ternary','switch'];
export const loops = ['for','while','do while'];
export const initial = {
  type:'int', a:'7', b:'2', c:'3', op:'/', second:'none', group:'C precedence',
  form:'if / else', test:'>', join:'none', test2:'<', loop:'for', limit:'4', step:'1', action:'sum',
};
export type Options = typeof initial;
export type Family = 'Expressions'|'Conditions'|'Loops';
export function generate(family:Family,o:Options) {
  let lines:string[] = [];
  const expression = family==='Expressions';
  const header = expression && o.type.endsWith('_t') ? '#include <stdint.h>\n' : '';
  const prefix = '#include <stdio.h>\n'+header+'\nint main(void) {\n    ';
  if(family==='Loops') {
    const condition = 'i < '+o.limit;
    const body = o.action==='sum' ? 'sum += i;' : o.action==='stop at 2' ? 'if (i == 2) break;\n    sum += i;' : 'if (i != 2) sum += i;';
    const update = 'i += '+o.step;
    lines = ['int i = 0, sum = 0;', o.loop==='for' ? 'for (; '+condition+'; '+update+') {' : o.loop==='while' ? 'while ('+condition+') {' : 'do {',
      '    '+body, ...(o.loop==='for'?[]:['    '+update+';']),o.loop==='do while'?'} while ('+condition+');':'}','printf("%d", sum);'];
  } else {
    const type = expression ? o.type : 'int';
    const two = expression ? !unary.includes(o.op) : true;
    const three = expression ? o.op==='a ? b : c' || (binary.includes(o.op) && o.second!=='none') :
      o.form==='else if'||o.form==='nested if'||(o.join!=='none' && o.form!=='switch');
    lines.push(type+' a = '+o.a+';');
    if(two && (expression || o.form!=='switch')) lines.push(type+' b = '+o.b+';');
    if(three) lines.push(type+' c = '+o.c+';');
    if(!expression) {
      const one='a '+o.test+' b', other='a '+o.test2+' c';
      const test=o.join==='none'?one:one+' '+o.join+' '+other;
      if(o.form==='switch') lines.push('switch (a) {','    case 0: puts("zero"); break;','    case 1: puts("one"); break;','    default: puts("other");','}');
      else if(o.form==='ternary') lines.push('puts('+test+' ? "yes" : "no");');
      else if(o.form==='nested if') lines.push('if ('+one+') {','    if ('+other+') puts("both");','    else puts("first only");','} else puts("first failed");');
      else if(o.form==='else if') lines.push('if ('+one+') puts("first");','else if ('+other+') puts("second");','else puts("neither");');
      else {
        lines.push('if ('+test+') {','    puts("yes");','}');
        if(o.form!=='if') lines.push('else {','    puts("no");','}');
      }
    } else {
      let expr = two && o.op!=='a ? b : c' && o.op!=='(a, b)' ? 'a '+o.op+' b' : o.op;
      if(three && o.op!=='a ? b : c') {
        const right = 'b '+o.second+' c';
        expr = o.group==='Right first' ? 'a '+o.op+' ('+right+')' : (o.group==='Left first'?'('+expr+')':expr)+' '+o.second+' c';
      }
      const float = ['float','double','long double'].includes(type);
      const unsigned = type.startsWith('unsigned') || type.startsWith('uint') || type==='size_t';
      const fmt = float || o.op==='(double)a' ? ['%.10Lg','long double'] :
        unsigned && !['unsigned char','unsigned short','uint8_t','uint16_t'].includes(type) && o.op!=='(int)a' ? ['%llu','unsigned long long'] : ['%lld','long long'];
      const plain=type==='int' && !['(double)a','sizeof a','(a, b)'].includes(o.op);
      lines.push(plain?'printf("%d", '+expr+');':'printf("'+fmt[0]+'", ('+fmt[1]+')('+expr+'));');
      if(assignments.includes(o.op)||o.op.includes('++')||o.op.includes('--')) lines.push(plain?'printf("\\na is now %d", a);':'printf("\\na is now '+fmt[0]+'", ('+fmt[1]+')a);');
    }
  }
  return prefix+lines.join('\n    ')+'\n    return 0;\n}';
}

export function checkInputs(f: Family, o:Options) {
  if(f==='Loops') return '';
  const pair=binary.includes(o.op);
  const values = [o.a];
  if (f==='Expressions') {
    if (!unary.includes(o.op)) values.push(o.b);
    if ((pair && o.second!=='none') || o.op==='a ? b : c') values.push(o.c);
  } else {
    if(o.form!=='switch') values.push(o.b);
    if(['nested if','else if'].includes(o.form) || (o.form!=='switch' && o.join!=='none')) values.push(o.c);
  }
  for(const [i,value] of values.entries()){
    if(!/^[+-]?(?:0[xX][0-9a-fA-F]+|0[bB][01]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|'[^'\\]')$/.test(value.trim()))
      return 'Enter a number for '+('abc'[i])+', such as 7 or 0x10. Use Edit code for expressions.';
  }
  if (f==='Expressions' && ['float','double','long double'].includes(o.type)
    && [o.op,pair?o.second:'none'].some(op=>['%','&','|','^','<<','>>','~a','%=','&=','|=','^=','<<=','>>='].includes(op)))
    return 'Remainder and bitwise operators need integer operands. Try int or unsigned int.';
  return '';
}
