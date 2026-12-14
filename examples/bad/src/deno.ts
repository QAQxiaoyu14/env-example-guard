// Deno-style access, also undocumented.
const denoSecret = Deno.env.get('MISSING_DENO');
console.log(denoSecret ? 'set' : 'unset');
