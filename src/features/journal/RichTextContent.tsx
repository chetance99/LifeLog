import { Fragment, type ReactNode } from 'react'
import { Box } from '@chakra-ui/react'

interface Mark {
  type: string
  attrs?: Record<string, unknown>
}

interface TextNode {
  type: 'text'
  text?: string
  marks?: Mark[]
}

interface ElementNode {
  type: string
  attrs?: Record<string, unknown>
  content?: Array<ElementNode | TextNode>
  text?: string
  marks?: Mark[]
}

function renderMarks(text: ReactNode, marks: Mark[] | undefined, key: string): ReactNode {
  if (!marks || marks.length === 0) return text
  let result: ReactNode = text
  marks.forEach((mark, index) => {
    const markKey = `${key}-m${index}`
    switch (mark.type) {
      case 'bold':
        result = <strong key={markKey}>{result}</strong>
        break
      case 'italic':
        result = <em key={markKey}>{result}</em>
        break
      case 'strike':
        result = <s key={markKey}>{result}</s>
        break
      case 'underline':
        result = <u key={markKey}>{result}</u>
        break
      case 'code':
        result = <code key={markKey}>{result}</code>
        break
      case 'link': {
        const rawHref = typeof mark.attrs?.href === 'string' ? mark.attrs.href : ''
        const href = /^(https?:\/\/|mailto:)/i.test(rawHref) ? rawHref : rawHref ? `https://${rawHref}` : ''
        if (!href) break
        result = (
          <a key={markKey} href={href} target="_blank" rel="noopener noreferrer nofollow">
            {result}
          </a>
        )
        break
      }
      default:
        break
    }
  })
  return result
}

function renderNode(node: ElementNode | TextNode, key: string): ReactNode {
  if (node.type === 'text') {
    return <Fragment key={key}>{renderMarks((node as TextNode).text ?? '', node.marks, key)}</Fragment>
  }
  const element = node as ElementNode
  const children = element.content?.map((child, index) => renderNode(child, `${key}-${index}`))

  switch (element.type) {
    case 'doc':
      return <Fragment key={key}>{children}</Fragment>
    case 'paragraph':
      return <p key={key}>{children && children.length > 0 ? children : <br />}</p>
    case 'heading': {
      const level = Number(element.attrs?.level ?? 2)
      return level === 3 ? <h3 key={key}>{children}</h3> : <h2 key={key}>{children}</h2>
    }
    case 'bulletList':
      return <ul key={key}>{children}</ul>
    case 'orderedList':
      return <ol key={key}>{children}</ol>
    case 'listItem':
      return <li key={key}>{children}</li>
    case 'blockquote':
      return <blockquote key={key}>{children}</blockquote>
    case 'codeBlock':
      return (
        <pre key={key}>
          <code>{children}</code>
        </pre>
      )
    case 'horizontalRule':
      return <hr key={key} />
    case 'hardBreak':
      return <br key={key} />
    case 'image': {
      const src = typeof element.attrs?.src === 'string' ? element.attrs.src : ''
      if (!/^(https?:\/\/|data:image\/)/i.test(src)) return null
      return <img key={key} src={src} alt={typeof element.attrs?.alt === 'string' ? element.attrs.alt : ''} loading="lazy" />
    }
    default:
      return children ? <div key={key}>{children}</div> : null
  }
}

/**
 * Safely renders stored TipTap JSON as React elements. No HTML strings are
 * injected into the page, and links are restricted to web and mail protocols.
 */
export function RichTextContent({ doc }: { doc: Record<string, unknown> }) {
  const root = doc as unknown as ElementNode
  if (!root || root.type !== 'doc' || !Array.isArray(root.content)) {
    return (
      <Box className="ll-prose">
        <p>This entry has no readable content.</p>
      </Box>
    )
  }
  return <Box className="ll-prose">{root.content.map((node, index) => renderNode(node, `n${index}`))}</Box>
}
