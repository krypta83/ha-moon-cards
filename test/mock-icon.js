// Attrappe für ha-icon (ohne Home Assistant): zeichnet die MDI-Icons über Iconify, Grösse aus --mdc-icon-size
document.head.append(Object.assign(document.createElement("script"), { src: "https://cdn.jsdelivr.net/npm/iconify-icon@2/dist/iconify-icon.min.js" }));
customElements.define("ha-icon", class extends HTMLElement {
  static get observedAttributes() { return ["icon"]; }
  attributeChangedCallback() {
    this.innerHTML = `<iconify-icon icon="${this.getAttribute("icon")}" width="1em" height="1em" style="display:block;font-size:var(--mdc-icon-size,24px)"></iconify-icon>`;
  }
});
