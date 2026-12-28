// Lightweight dependency-free smoke tests of the rendering and demo state.
// The actual DOM, focus and pixel layout should additionally be tested in a browser.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const app={innerHTML:''};
const dummy={innerHTML:'',classList:{add(){},remove(){}},showModal(){},close(){},querySelector(){return {addEventListener(){}}}};
const listeners={};
const storage={};
const sandbox={
 console,location:{hash:''},localStorage:{getItem:k=>storage[k]||null,setItem:(k,v)=>storage[k]=v},
 document:{getElementById:id=>id==='app'?app:id==='recipe-search'?null:dummy,addEventListener:(n,f)=>listeners[n]=f},
 window:{addEventListener(){},scrollTo(){}},matchMedia:()=>({matches:false}),
 setTimeout:()=>1,clearTimeout:()=>{},FormData,Blob,URL
};
vm.createContext(sandbox);
for(const f of ['data.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),sandbox,{filename:f});
const run=code=>vm.runInContext(code,sandbox);
for(const [route,title] of [['login','Welcome back'],['discover','What’s cooking today?'],['recipe/veg-pulao','Vegetable Pulao'],['planner','Meal calendar'],['shopping','Shopping list'],['profile','Your profile'],['create','Create a recipe'],['admin','Admin dashboard'],['favorites','Favorite recipes']]){
 sandbox.location.hash='#/'+route;
 run('ui.draft=null;render()');
 assert.ok(app.innerHTML.includes(title),route+' did not render');
 assert.ok(!app.innerHTML.includes('undefined'),route+' contains undefined');
}
sandbox.location.hash='#/discover';
run("ui.query='rasam';");
assert.equal(run('matches().length'),1);
assert.equal(run('matches()[0].id'),'tomato-rasam');
run("ui.query='';ui.category='Breakfast'");
assert.ok(run("matches().every(r=>r.category==='Breakfast')"));
run("ui.category='All';ui.ingredientSearch=true;ui.ingredients=['Tomato']");
assert.ok(run("matches().every(r=>r.ingredients.some(i=>i.name.toLowerCase().includes('tomato')))"));
run("ui.ingredientSearch=false;state.favorites=toggle(state.favorites,'paneer-bowl');save()");
assert.ok(run("state.favorites.includes('paneer-bowl')"));
assert.ok(JSON.parse(storage['mealmate-v1']).favorites.includes('paneer-bowl'));
sandbox.location.hash='#/recipe/veg-pulao';
run('ui.servings=8;render()');
assert.ok(app.innerHTML.includes('Basmati rice — 4 cups'));
run("setMeal(0,0,'Oats')");
assert.equal(run('state.plan[0][0]'),'Oats');
run('generateShopping()');
assert.ok(run("state.shopping['Grains & Pulses'].some(x=>x.includes('Oats'))"));
assert.equal(sandbox.location.hash,'#/shopping');
console.log('PASS: screen markup, search, category filter, ingredient search, favorites, portion calculation, meal update, shopping generation.');

// Image-integration regression tests, including old stored recipes with no photo field.
const photoPaths=JSON.parse(run("JSON.stringify(state.recipes.map(r=>recipePhoto(r)))"));
assert.equal(photoPaths.length,15);
assert.equal(new Set(photoPaths).size,15);
for(const rel of [...photoPaths,'assets/images/hero.webp','assets/images/no-photo.webp']){
 const bytes=fs.readFileSync(path.join(root,rel));
 assert.equal(bytes.toString('ascii',0,4),'RIFF',rel+' is not a valid WebP container');
 assert.equal(bytes.toString('ascii',8,12),'WEBP',rel+' is not a valid WebP image');
}
sandbox.location.hash='#/login';
run('render()');
assert.ok(app.innerHTML.includes('assets/images/hero.webp'));
sandbox.location.hash='#/discover';
run("ui.query='';ui.category='All';ui.ingredientSearch=false;ui.filtersApplied=false;render()");
assert.ok(app.innerHTML.includes('assets/images/veg-pulao.webp'));
assert.ok(app.innerHTML.includes('assets/images/tomato-rasam.webp'));
assert.ok(app.innerHTML.includes('assets/images/paneer-bowl.webp'));
assert.equal(run("recipePhoto({id:'new-custom-recipe'})"),'assets/images/no-photo.webp');
assert.equal(run("recipePhoto({id:'veg-pulao',photo:'data:image/png;base64,example'})"),'data:image/png;base64,example');
sandbox.location.hash='#/recipe/veg-pulao';
run('render()');
assert.ok(app.innerHTML.includes('class="photo detail"><img src="assets/images/veg-pulao.webp"'));
sandbox.location.hash='#/profile';
run('render()');
assert.ok(app.innerHTML.includes('assets/images/fruit-custard.webp'));
assert.ok(app.innerHTML.includes('assets/images/masala-dosa.webp'));
sandbox.location.hash='#/create';
run('ui.draft=null;render()');
assert.ok(app.innerHTML.includes('id="photo-file"'));
assert.ok(app.innerHTML.includes('image/jpeg,image/png,image/webp,image/gif'));
const broken={tagName:'IMG',dataset:{fallback:'true'},getAttribute:()=> 'broken.jpg'};
listeners.error({target:broken});
assert.equal(broken.src,'assets/images/no-photo.webp');
console.log('PASS: all 17 local WebP assets, hero, desktop/mobile card paths, details, favorites, older data compatibility, custom image priority, upload input and fallback handling.');
