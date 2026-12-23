import { useMemo, useState } from 'react'
import { Box, Flex, HStack, Input, Text } from '@chakra-ui/react'
import { Plus, X } from 'lucide-react'
import { MAX_TAGS, MAX_TAG_LENGTH } from '@/lib/constants'

export function TagInput({
  tags,
  onChange,
  suggestions = [],
  id = 'journal-tags',
}: {
  tags: string[]
  onChange: (tags: string[]) => void
  suggestions?: string[]
  id?: string
}) {
  const [draft, setDraft] = useState('')
  const [message, setMessage] = useState<string | null>(null)

  const remainingSuggestions = useMemo(() => {
    const existing = new Set(tags.map((tag) => tag.toLowerCase()))
    const query = draft.trim().toLowerCase()
    return suggestions
      .filter((tag) => !existing.has(tag.toLowerCase()))
      .filter((tag) => (query ? tag.toLowerCase().includes(query) : true))
      .slice(0, 8)
  }, [suggestions, tags, draft])

  function addTag(raw: string) {
    const clean = raw.replace(/,/g, ' ').replace(/\s+/g, ' ').trim()
    if (!clean) return
    if (clean.length > MAX_TAG_LENGTH) {
      setMessage(`Tags can be up to ${MAX_TAG_LENGTH} characters.`)
      return
    }
    if (tags.some((tag) => tag.toLowerCase() === clean.toLowerCase())) {
      setMessage('That tag is already added.')
      setDraft('')
      return
    }
    if (tags.length >= MAX_TAGS) {
      setMessage(`You can add up to ${MAX_TAGS} tags.`)
      return
    }
    onChange([...tags, clean])
    setDraft('')
    setMessage(null)
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addTag(draft)
    } else if (event.key === 'Backspace' && draft === '' && tags.length > 0) {
      onChange(tags.slice(0, -1))
    }
  }

  return (
    <Box>
      <Flex
        wrap="wrap"
        gap="1.5"
        align="center"
        px="2.5"
        py="2"
        borderWidth="1px"
        borderColor={message ? 'border.error' : 'border'}
        borderRadius="xl"
        bg="bg.panel"
        cursor="text"
        onClick={() => document.getElementById(id)?.focus()}
      >
        {tags.map((tag) => (
          <HStack
            key={tag}
            gap="1"
            pl="2.5"
            pr="1"
            py="0.5"
            borderRadius="full"
            bg="teal.subtle"
            color="teal.fg"
            fontSize="xs"
            fontWeight="500"
            maxW="100%"
          >
            <Text as="span" truncate>
              #{tag}
            </Text>
            <Box
              as="button"
              aria-label={`Remove tag ${tag}`}
              onClick={(event: React.MouseEvent) => {
                event.stopPropagation()
                onChange(tags.filter((item) => item !== tag))
              }}
              display="inline-flex"
              alignItems="center"
              justifyContent="center"
              w="4"
              h="4"
              borderRadius="full"
              _hover={{ bg: 'teal.200' }}
              _dark={{ _hover: { bg: 'teal.800' } }}
            >
              <X size={11} />
            </Box>
          </HStack>
        ))}
        <Input
          id={id}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            if (message) setMessage(null)
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (draft.trim()) addTag(draft)
          }}
          placeholder={tags.length === 0 ? 'Add tags, e.g. gratitude, travel…' : tags.length >= MAX_TAGS ? 'Tag limit reached' : 'Add another…'}
          disabled={tags.length >= MAX_TAGS}
          variant="flushed"
          border="none"
          _focusVisible={{ boxShadow: 'none' }}
          flex="1"
          minW="140px"
          h="7"
          px="1"
          fontSize="sm"
          aria-label="Add a tag"
        />
      </Flex>
      {message ? (
        <Text fontSize="xs" color="fg.error" mt="1.5">
          {message}
        </Text>
      ) : (
        <Text fontSize="xs" color="fg.subtle" mt="1.5">
          Press Enter or comma to add. {tags.length}/{MAX_TAGS} tags.
        </Text>
      )}
      {remainingSuggestions.length > 0 ? (
        <Flex gap="1.5" wrap="wrap" mt="2.5" align="center">
          <Text fontSize="xs" color="fg.subtle" mr="1">
            {tags.length === 0 ? 'Suggestions:' : 'More:'}
          </Text>
          {remainingSuggestions.map((tag) => (
            <Box
              key={tag}
              as="button"
              onClick={() => addTag(tag)}
              display="inline-flex"
              alignItems="center"
              gap="1"
              px="2.5"
              py="0.5"
              borderRadius="full"
              borderWidth="1px"
              borderColor="border"
              bg="bg.panel"
              fontSize="xs"
              color="fg.muted"
              _hover={{ borderColor: 'teal.300', color: 'teal.600' }}
            >
              <Plus size={11} /> {tag}
            </Box>
          ))}
        </Flex>
      ) : null}
    </Box>
  )
}
