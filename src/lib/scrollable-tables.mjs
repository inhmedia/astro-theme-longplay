// A Sätteri plugin (Astro's default Markdown processor) that puts each table in
// a focusable, labelled region that scrolls sideways, so a wide one doesn't run
// off a phone. The table keeps its layout, which is what screen readers go by.

/** @type {import('satteri').HastPluginDefinition} */
export const scrollableTables = {
  name: 'longplay-scrollable-tables',
  element: {
    filter: ['table'],
    visit(node, ctx) {
      ctx.wrapNode(node, {
        type: 'element',
        tagName: 'div',
        properties: { className: ['table-scroll'], tabIndex: 0, role: 'region', ariaLabel: 'Table' },
        children: [],
      });
    },
  },
};
