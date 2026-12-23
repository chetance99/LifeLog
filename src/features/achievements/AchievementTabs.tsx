import { Flex } from '@chakra-ui/react'
import { Award, Trophy } from 'lucide-react'
import { RouterBox } from '@/components/ui/primitives'

export function AchievementTabs({ active }: { active: 'achievements' | 'badges' }) {
  const tabs = [
    { key: 'achievements', label: 'Achievements', to: '/achievements', icon: Trophy },
    { key: 'badges', label: 'Badges', to: '/badges', icon: Award },
  ] as const

  return (
    <Flex
      as="nav"
      aria-label="Achievements sections"
      gap="1"
      p="1"
      mb="6"
      bg="bg.muted"
      borderRadius="xl"
      w={{ base: '100%', sm: 'fit-content' }}
      borderWidth="1px"
      borderColor="border.muted"
    >
      {tabs.map((tab) => {
        const isActive = active === tab.key
        const Icon = tab.icon
        return (
          <RouterBox
            key={tab.key}
            to={tab.to}
            flex={{ base: '1', sm: 'initial' }}
            display="flex"
            alignItems="center"
            justifyContent="center"
            gap="2"
            px="4"
            py="2"
            borderRadius="lg"
            fontSize="sm"
            fontWeight={isActive ? '600' : '500'}
            color={isActive ? 'fg' : 'fg.muted'}
            bg={isActive ? 'bg.panel' : 'transparent'}
            boxShadow={isActive ? 'card' : 'none'}
            _hover={{ color: 'fg' }}
            aria-current={isActive ? 'page' : undefined}
            css={{ textDecoration: 'none' }}
          >
            <Icon size={15} aria-hidden="true" />
            {tab.label}
          </RouterBox>
        )
      })}
    </Flex>
  )
}
