function show(box, post, error) {
  // ruleid: user-text-as-html
  box.innerHTML = post.content;
  // ruleid: user-text-as-html
  box.innerHTML = '<p>' + post.author.name + '</p>';
  // ruleid: user-text-as-html
  box.insertAdjacentHTML('beforeend', post.title);
  // ok: user-text-as-html
  box.textContent = post.content;
  // ok: user-text-as-html
  box.innerHTML = '<p>' + escapeHtml(post.author.name) + '</p>';
  // ok: user-text-as-html
  const greet = (person) => `Hello ${person.name}`;
  // ok: user-text-as-html
  if (post.likes > 3) console.log(`popular: ${post.title}`);
  // ok: user-text-as-html
  box.innerHTML = `<p>${error.message}</p>`;

  // ruleid: js-runs-text-as-code
  eval(post.content);
  // ruleid: js-runs-text-as-code
  new Function('x', post.content)(1);
  // ok: js-runs-text-as-code
  JSON.parse(post.content);
  return greet;
}
