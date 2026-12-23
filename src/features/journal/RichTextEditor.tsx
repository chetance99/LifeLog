import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { Box, Button, Field, HStack, Input, Text, VStack } from '@chakra-ui/react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Placeholder } from '@tiptap/extensions'
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
  Unlink,
} from 'lucide-react'
import { AppDialog } from '@/components/ui/primitives'

export interface RichTextEditorProps {
  value: Record<string, unknown>
  onChange: (json: Record<string, unknown>, text: string) => void
  placeholder?: string
  ariaLabel?: string
}

function ToolbarButton({
  label,
  onClick,
  active = false,
  disabled = false,
  children,
}: {
  label: string
  onClick: () => void
  active?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      size="xs"
      variant="ghost"
      px="2"
      h="8"
      minW="8"
      borderRadius="lg"
      color={active ? 'teal.800' : 'fg.muted'}
      bg={active ? 'teal.subtle' : 'transparent'}
      _hover={{ bg: active ? 'teal.subtle' : 'bg.muted', color: active ? 'teal.800' : 'fg' }}
      _dark={{ color: active ? 'teal.100' : 'fg.muted', bg: active ? 'teal.900' : 'transparent' }}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={active}
    >
      {children}
    </Button>
  )
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Start writing…',
  ariaLabel = 'Journal entry content',
}: RichTextEditorProps) {
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const [linkOpen, setLinkOpen] = useState(false)
  const lastEmittedRef = useRef<string>('')
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
        },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    editorProps: {
      attributes: {
        class: 'll-prose',
        'aria-label': ariaLabel,
        role: 'textbox',
        'aria-multiline': 'true',
      },
    },
    onUpdate: ({ editor: instance }) => {
      const json = instance.getJSON() as Record<string, unknown>
      const text = instance.getText({ blockSeparator: '\n' })
      lastEmittedRef.current = JSON.stringify(json)
      onChangeRef.current(json, text)
    },
    onSelectionUpdate: () => bump(),
    onTransaction: () => bump(),
    onFocus: () => bump(),
    onBlur: () => bump(),
  })

  // Pull in external changes such as restoring a local draft or loading an
  // entry for editing.
  useEffect(() => {
    if (!editor) return
    const serialized = JSON.stringify(value ?? {})
    if (serialized === JSON.stringify(editor.getJSON())) return
    if (serialized === lastEmittedRef.current) return
    editor.commands.setContent(value, { emitUpdate: false })
  }, [editor, value])

  if (!editor) {
    return <Box borderWidth="1px" borderColor="border" borderRadius="xl" minH="340px" bg="bg.panel" />
  }

  function applyLink(url: string) {
    if (!editor) return
    if (!url) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    const href = /^(https?:\/\/|mailto:)/i.test(url) ? url : `https://${url}`
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
  }

  const can = editor.can()

  return (
    <Box>
      <HStack
        gap="0.5"
        wrap="wrap"
        px="2"
        py="1.5"
        borderWidth="1px"
        borderColor="border"
        borderBottomWidth="0"
        borderTopRadius="xl"
        bg="bg.subtle"
        role="toolbar"
        aria-label="Formatting"
      >
        <ToolbarButton
          label="Heading 2"
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 size={15} />
        </ToolbarButton>
        <ToolbarButton
          label="Heading 3"
          active={editor.isActive('heading', { level: 3 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 size={15} />
        </ToolbarButton>
        <Box w="1px" h="5" bg="border" mx="1" aria-hidden="true" />
        <ToolbarButton label="Bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Bold size={15} />
        </ToolbarButton>
        <ToolbarButton label="Italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Italic size={15} />
        </ToolbarButton>
        <ToolbarButton
          label="Strikethrough"
          active={editor.isActive('strike')}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough size={15} />
        </ToolbarButton>
        <Box w="1px" h="5" bg="border" mx="1" aria-hidden="true" />
        <ToolbarButton
          label="Bullet list"
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List size={15} />
        </ToolbarButton>
        <ToolbarButton
          label="Numbered list"
          active={editor.isActive('orderedList')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered size={15} />
        </ToolbarButton>
        <ToolbarButton
          label="Quote"
          active={editor.isActive('blockquote')}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote size={15} />
        </ToolbarButton>
        <ToolbarButton label="Inline code" active={editor.isActive('code')} onClick={() => editor.chain().focus().toggleCode().run()}>
          <Code size={15} />
        </ToolbarButton>
        <ToolbarButton
          label="Code block"
          active={editor.isActive('codeBlock')}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        >
          <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700 }}>{'{ }'}</span>
        </ToolbarButton>
        <Box w="1px" h="5" bg="border" mx="1" aria-hidden="true" />
        <ToolbarButton label="Add link" active={editor.isActive('link')} onClick={() => setLinkOpen(true)}>
          <Link2 size={15} />
        </ToolbarButton>
        {editor.isActive('link') ? (
          <ToolbarButton
            label="Remove link"
            onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
          >
            <Unlink size={15} />
          </ToolbarButton>
        ) : null}
        <ToolbarButton label="Divider" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
          <Minus size={15} />
        </ToolbarButton>
        <Box flex="1" />
        <ToolbarButton label="Undo" disabled={!can.undo()} onClick={() => editor.chain().focus().undo().run()}>
          <Undo2 size={15} />
        </ToolbarButton>
        <ToolbarButton label="Redo" disabled={!can.redo()} onClick={() => editor.chain().focus().redo().run()}>
          <Redo2 size={15} />
        </ToolbarButton>
      </HStack>

      <Box
        className="ll-editor"
        borderWidth="1px"
        borderColor="border"
        borderBottomRadius="xl"
        bg="bg.panel"
        px={{ base: '4', md: '6' }}
        py={{ base: '4', md: '5' }}
        minH="340px"
        cursor="text"
        onClick={(event) => {
          if (event.target === event.currentTarget) editor.commands.focus()
        }}
      >
        <EditorContent editor={editor} />
      </Box>

      <Text fontSize="xs" color="fg.subtle" mt="2" textAlign="right">
        {editor.getText().length} characters · Markdown shortcuts like ## and - work too
      </Text>

      <LinkDialog
        open={linkOpen}
        initialUrl={(editor.getAttributes('link').href as string | undefined) ?? ''}
        onClose={() => setLinkOpen(false)}
        onApply={(url) => {
          applyLink(url)
          setLinkOpen(false)
        }}
      />
    </Box>
  )
}

function LinkDialog({
  open,
  initialUrl,
  onClose,
  onApply,
}: {
  open: boolean
  initialUrl: string
  onClose: () => void
  onApply: (url: string) => void
}) {
  const [url, setUrl] = useState(initialUrl)

  useEffect(() => {
    if (open) setUrl(initialUrl)
  }, [open, initialUrl])

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="Add a link"
      description="Paste a web address. Leave it empty to remove the link from the selected text."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button colorPalette="teal" onClick={() => onApply(url.trim())}>
            Apply link
          </Button>
        </>
      }
    >
      <VStack align="stretch" gap="3">
        <Field.Root>
          <Field.Label htmlFor="editor-link-url">URL</Field.Label>
          <Input
            id="editor-link-url"
            placeholder="https://example.com"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onApply(url.trim())
              }
            }}
            autoFocus
          />
        </Field.Root>
        <Text fontSize="xs" color="fg.subtle">
          Links open in a new tab.
        </Text>
      </VStack>
    </AppDialog>
  )
}
