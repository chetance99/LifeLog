import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { Box, IconButton, Menu, Portal } from '@chakra-ui/react'
import { BookOpen, CalendarPlus, Flag, Plus, Target, Trophy } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { GoalFormDialog } from '@/features/goals/GoalFormDialog'
import { TimelineEventDialog } from '@/features/timeline/TimelineEventDialog'
import type { Goal } from '@/types/domain'

interface QuickAddContextValue {
  openGoal: (goal?: Goal | null) => void
  openEvent: (eventId?: string | null) => void
}

const QuickAddContext = createContext<QuickAddContextValue | null>(null)

export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [goalOpen, setGoalOpen] = useState(false)
  const [goalToEdit, setGoalToEdit] = useState<Goal | null>(null)
  const [eventOpen, setEventOpen] = useState(false)
  const [eventId, setEventId] = useState<string | null>(null)

  const openGoal = useCallback((goal?: Goal | null) => {
    setGoalToEdit(goal ?? null)
    setGoalOpen(true)
  }, [])

  const openEvent = useCallback((id?: string | null) => {
    setEventId(id ?? null)
    setEventOpen(true)
  }, [])

  const value = useMemo(() => ({ openGoal, openEvent }), [openGoal, openEvent])

  return (
    <QuickAddContext.Provider value={value}>
      {children}
      <GoalFormDialog open={goalOpen} onOpenChange={setGoalOpen} goal={goalToEdit} />
      <TimelineEventDialog open={eventOpen} onOpenChange={setEventOpen} eventId={eventId} />
    </QuickAddContext.Provider>
  )
}

export function useQuickAdd(): QuickAddContextValue {
  const ctx = useContext(QuickAddContext)
  if (!ctx) throw new Error('useQuickAdd must be used inside QuickAddProvider')
  return ctx
}

const itemStyles = {
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  px: '3',
  py: '2.5',
  borderRadius: 'lg',
  fontSize: 'sm',
  fontWeight: '500',
  cursor: 'pointer',
  color: 'fg',
  _hover: { bg: 'bg.subtle' },
  _focusVisible: { bg: 'bg.subtle', outline: 'none' },
} as const

export function QuickAddMenu({
  variant = 'sidebar',
  compact = false,
}: {
  variant?: 'sidebar' | 'fab' | 'button'
  compact?: boolean
}) {
  const navigate = useNavigate()
  const { openGoal, openEvent } = useQuickAdd()

  return (
    <Menu.Root
      positioning={{ placement: variant === 'fab' || compact ? 'top-end' : 'bottom-start' }}
    >
      <Menu.Trigger asChild>
        {variant === 'fab' ? (
          <IconButton
            aria-label="Add something new"
            borderRadius="full"
            w="56px"
            h="56px"
            colorPalette="teal"
            boxShadow="lift"
            borderWidth="1px"
            borderColor="whiteAlpha.300"
            _active={{ transform: 'scale(0.96)' }}
          >
            <Plus size={26} />
          </IconButton>
        ) : (
          <Box
            as="button"
            w={compact ? '44px' : '100%'}
            h={compact ? '44px' : 'auto'}
            mx={compact ? 'auto' : undefined}
            display="flex"
            alignItems="center"
            justifyContent={variant === 'sidebar' || compact ? 'center' : 'flex-start'}
            gap="2"
            px={compact ? '0' : '4'}
            py={compact ? '0' : '2.5'}
            borderRadius="xl"
            bg="teal.700"
            color="white"
            fontWeight="600"
            fontSize="sm"
            boxShadow="0 8px 18px -10px rgba(31, 61, 53, 0.65)"
            transition="background 150ms ease, transform 150ms ease"
            _hover={{ bg: 'teal.800' }}
            _active={{ transform: 'scale(0.985)' }}
            _dark={{ bg: 'teal.500', color: 'teal.950', _hover: { bg: 'teal.400' } }}
            aria-label="Add something new"
          >
            <Plus size={compact ? 20 : 17} strokeWidth={2.4} aria-hidden="true" />
            {compact ? null : 'Add'}
          </Box>
        )}
      </Menu.Trigger>
      <Portal>
        <Menu.Positioner>
          <Menu.Content
            bg="bg.panel"
            borderWidth="1px"
            borderColor="border"
            borderRadius="2xl"
            boxShadow="lift"
            p="2"
            minW="248px"
            zIndex="popover"
          >
            <Menu.Item value="achievement" onSelect={() => navigate('/achievements/new')} {...itemStyles}>
              <Box color="teal.600" _dark={{ color: 'teal.300' }}><Trophy size={17} /></Box>
              <Box>
                <Box>Achievement</Box>
                <Box fontSize="xs" color="fg.subtle" fontWeight="400">Guided steps or a quick record</Box>
              </Box>
            </Menu.Item>
            <Menu.Item value="journal" onSelect={() => navigate('/journal/new')} {...itemStyles}>
              <Box color="teal.600" _dark={{ color: 'teal.300' }}><BookOpen size={17} /></Box>
              <Box>
                <Box>Journal entry</Box>
                <Box fontSize="xs" color="fg.subtle" fontWeight="400">Reflect on a day or a thought</Box>
              </Box>
            </Menu.Item>
            <Menu.Item value="event" onSelect={() => openEvent(null)} {...itemStyles}>
              <Box color="teal.600" _dark={{ color: 'teal.300' }}><CalendarPlus size={17} /></Box>
              <Box>
                <Box>Life event or milestone</Box>
                <Box fontSize="xs" color="fg.subtle" fontWeight="400">Add a moment to your timeline</Box>
              </Box>
            </Menu.Item>
            <Menu.Item value="goal" onSelect={() => openGoal(null)} {...itemStyles}>
              <Box color="teal.600" _dark={{ color: 'teal.300' }}><Target size={17} /></Box>
              <Box>
                <Box>Future goal</Box>
                <Box fontSize="xs" color="fg.subtle" fontWeight="400">Set a target and track progress</Box>
              </Box>
            </Menu.Item>
            <Box borderTopWidth="1px" borderColor="border.muted" my="1.5" />
            <Menu.Item value="memory" onSelect={() => navigate('/vault?upload=1')} {...itemStyles}>
              <Box color="fg.muted"><Flag size={17} /></Box>
              <Box>Upload to Memory Vault</Box>
            </Menu.Item>
          </Menu.Content>
        </Menu.Positioner>
      </Portal>
    </Menu.Root>
  )
}
