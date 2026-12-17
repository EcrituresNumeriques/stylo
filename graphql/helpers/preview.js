const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { parse, walk, generate } = require('css-tree')
function shouldBePrefixed({ node, selectorName }) {
  return (
    node.type === 'Selector' &&
    node.children.first.type.endsWith('Selector') &&
    node.children.first.name !== selectorName &&
    node.children.first.name !== 'body' &&
    !(
      node.children.first.name === 'root' &&
      node.children.first.type === 'PseudoClassSelector'
    )
  )
}

/**
 * Walks all the rules from a plain text stylesheet,
 * and prefix adequate selectors with a className of our own.
 *
 * It helps "scoping" a copy/pasted stylesheet without using scoped WebComponents
 *
 * It makes it "easy" to inspect with https://astexplorer.net/
 * And by reading https://github.com/csstree/csstree/
 *
 * @param {String} selectorName
 * @param {String} css
 * @returns {String}
 */
function prefixRulesWith(selectorName, css) {
  const ast = parse(css)
  let inRule = false

  walk(ast, (node) => {
    if (node.type === 'Rule') {
      inRule = true
    }

    if (['AtRule', 'StyleSheet'].includes(node.type)) {
      inRule = false
    }

    // prefix adequate rules
    if (inRule && shouldBePrefixed({ node, selectorName })) {
      node.children.prependData({ type: 'Combinator', name: ' ' })
      node.children.prependData({ type: 'ClassSelector', name: selectorName })
    }

    // substitute body with selectorName
    if (node.type === 'TypeSelector' && node.name === 'body') {
      node.type = 'ClassSelector'
      node.name = selectorName
    }
  })

  return generate(ast)
}

/**
 * Stylesheet of the paginated preview when an article has none, prefixed once.
 */
const defaultStylesheet = prefixRulesWith(
  'stylo-pagedjs-container',
  readFileSync(join(__dirname, '..', 'data', 'preview.css'), 'utf8')
)

module.exports = { prefixRulesWith, defaultStylesheet }
