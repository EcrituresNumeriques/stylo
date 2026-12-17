import { Check, Copy } from 'lucide-react'
import { useState } from 'react'

import { Button } from '../components/atoms/index.js'
import { SegmentedControl } from '../components/molecules/index.js'

const modes = [
  { value: 'write', labelKey: 'article.editor.write' },
  { value: 'preview', labelKey: 'article.editor.preview' },
  { value: 'paged', labelKey: 'article.editor.pagedPreview' },
]

export default function ButtonStory() {
  const [mode, setMode] = useState('write')

  return (
    <>
      <h2>Boutons</h2>
      <h4>Primaire</h4>
      <Button primary={true}>Crée un article</Button>
      <h4>Secondaire</h4>
      <Button>Modifier les étiquettes</Button>
      <h4>Avec icônes</h4>
      <Button>
        <Check /> Enregistrer
      </Button>
      <h4>Icônes uniquement</h4>
      <Button icon={true}>
        <Copy />
      </Button>
      <h4>Choix exclusifs</h4>
      <SegmentedControl
        labelKey="article.editor.mode"
        options={modes}
        value={mode}
        onChange={setMode}
      />
      <h4>Choix exclusifs compacts</h4>
      <SegmentedControl
        labelKey="article.editor.mode"
        options={modes}
        value={mode}
        onChange={setMode}
        compact
      />
    </>
  )
}
