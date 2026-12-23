-- System categories, templates and badges. These are configuration, not sample
-- user data. Every new account starts with an empty journal.

insert into public.categories (id, user_id, name, color, icon, metric_key, is_system, sort_order)
values
  ('10000000-0000-4000-8000-000000000001', null, 'Education', '#5B6C9E', 'graduation-cap', 'learning_achievements', true, 10),
  ('10000000-0000-4000-8000-000000000002', null, 'Career', '#8A6A4A', 'briefcase', 'career_achievements', true, 20),
  ('10000000-0000-4000-8000-000000000003', null, 'Personal', '#6B7F6E', 'sprout', null, true, 30),
  ('10000000-0000-4000-8000-000000000004', null, 'Financial', '#A57B3E', 'piggy-bank', null, true, 40),
  ('10000000-0000-4000-8000-000000000005', null, 'Fitness', '#B05E4E', 'dumbbell', 'fitness_achievements', true, 50),
  ('10000000-0000-4000-8000-000000000006', null, 'Reading', '#7A5C8E', 'book-open', 'reading_books', true, 60),
  ('10000000-0000-4000-8000-000000000007', null, 'Travel', '#3F7F8C', 'plane', 'travel_achievements', true, 70),
  ('10000000-0000-4000-8000-000000000008', null, 'Entrepreneurship', '#B07A3B', 'rocket', null, true, 80),
  ('10000000-0000-4000-8000-000000000009', null, 'Family', '#B0627A', 'heart', null, true, 90)
on conflict (id) do update
set name = excluded.name,
    color = excluded.color,
    icon = excluded.icon,
    metric_key = excluded.metric_key,
    sort_order = excluded.sort_order;

insert into public.achievement_templates (id, category_id, user_id, title, description, icon, is_system, sort_order)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', null, 'Completed a course', 'What did you learn, and how has it changed the way you work or think?', 'book-open-check', true, 10),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', null, 'Earned a degree or certification', 'Capture the years of work behind this moment and what it means to you.', 'graduation-cap', true, 20),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', null, 'Finished a workshop or intensive', 'What did you practice, and what can you do now that you could not before?', 'presentation', true, 30),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', null, 'Started a new role', 'What drew you to this role, and what are you hoping to learn?', 'briefcase', true, 10),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002', null, 'Earned a promotion', 'Describe the impact that led here and the people who supported you.', 'trending-up', true, 20),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002', null, 'Delivered a major project', 'What did you ship, what obstacles did you overcome, and what changed because of it?', 'folder-check', true, 30),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000002', null, 'Spoke at an event', 'What was your message, and how did the room respond?', 'mic', true, 40),
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000003', null, 'Built a lasting habit', 'Which habit stuck, and what small changes made it possible?', 'repeat', true, 10),
  ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000003', null, 'Learned a new skill', 'What can you do now, and what did the learning journey look like?', 'lightbulb', true, 20),
  ('20000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000003', null, 'Overcame a personal challenge', 'What felt difficult at the start, and what are you proud of now?', 'mountain', true, 30),
  ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000004', null, 'Reached a savings milestone', 'What did you save for, and what did it take to get here?', 'piggy-bank', true, 10),
  ('20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000004', null, 'Paid off a debt', 'How does it feel to close this chapter?', 'circle-check', true, 20),
  ('20000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000004', null, 'Made my first investment', 'What did you learn about money and yourself?', 'line-chart', true, 30),
  ('20000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000005', null, 'Completed a workout', 'How did your body feel, and what are you proud of from the session?', 'dumbbell', true, 10),
  ('20000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000005', null, 'Reached a fitness personal record', 'Which record did you break, and what did it take?', 'trophy', true, 20),
  ('20000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000005', null, 'Completed a race or challenge', 'Describe the training, the day itself and the finish.', 'medal', true, 30),
  ('20000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000006', null, 'Finished a book', 'What stayed with you? A sentence, an idea or a feeling is enough.', 'book-open', true, 10),
  ('20000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000006', null, 'Reached a reading goal', 'How many books did you read, and which one mattered most?', 'library', true, 20),
  ('20000000-0000-4000-8000-000000000019', '10000000-0000-4000-8000-000000000006', null, 'Discovered a favourite author', 'What drew you to their writing, and what will you read next?', 'bookmark', true, 30),
  ('20000000-0000-4000-8000-000000000020', '10000000-0000-4000-8000-000000000007', null, 'Took a memorable trip', 'Where did you go, who was with you, and what do you want to remember?', 'plane', true, 10),
  ('20000000-0000-4000-8000-000000000021', '10000000-0000-4000-8000-000000000007', null, 'Visited a new place', 'What surprised you most about this place?', 'map-pin', true, 20),
  ('20000000-0000-4000-8000-000000000022', '10000000-0000-4000-8000-000000000007', null, 'Completed a travel adventure', 'What was the most challenging or unforgettable part?', 'compass', true, 30),
  ('20000000-0000-4000-8000-000000000023', '10000000-0000-4000-8000-000000000008', null, 'Launched a product or service', 'What did you build, for whom, and what did launching teach you?', 'rocket', true, 10),
  ('20000000-0000-4000-8000-000000000024', '10000000-0000-4000-8000-000000000008', null, 'Landed my first customer', 'How did it happen, and what did that first yes mean?', 'handshake', true, 20),
  ('20000000-0000-4000-8000-000000000025', '10000000-0000-4000-8000-000000000008', null, 'Reached a revenue milestone', 'What did this milestone make possible?', 'badge-dollar-sign', true, 30),
  ('20000000-0000-4000-8000-000000000026', '10000000-0000-4000-8000-000000000009', null, 'Celebrated a family milestone', 'Who was there, and what made the day meaningful?', 'heart', true, 10),
  ('20000000-0000-4000-8000-000000000027', '10000000-0000-4000-8000-000000000009', null, 'Welcomed a new family member', 'What do you want them to know about this moment?', 'baby', true, 20),
  ('20000000-0000-4000-8000-000000000028', '10000000-0000-4000-8000-000000000009', null, 'Made a cherished family memory', 'Where were you, and what made everyone laugh?', 'home', true, 30)
on conflict (id) do update
set category_id = excluded.category_id,
    title = excluded.title,
    description = excluded.description,
    icon = excluded.icon,
    sort_order = excluded.sort_order;

insert into public.badge_definitions (id, user_id, code, name, description, icon, color, metric, threshold, is_system)
values
  ('30000000-0000-4000-8000-000000000001', null, 'reading_1', 'First Chapter', 'Finished your first book.', 'book-open', '#7A5C8E', 'reading_books', 1, true),
  ('30000000-0000-4000-8000-000000000002', null, 'reading_20', 'Page Turner', 'Read 20 books.', 'book-open', '#7A5C8E', 'reading_books', 20, true),
  ('30000000-0000-4000-8000-000000000003', null, 'reading_50', 'Shelf Builder', 'Read 50 books.', 'library', '#7A5C8E', 'reading_books', 50, true),
  ('30000000-0000-4000-8000-000000000004', null, 'reading_100', 'Century Reader', 'Read 100 books.', 'library', '#7A5C8E', 'reading_books', 100, true),
  ('30000000-0000-4000-8000-000000000005', null, 'reading_500', 'Library Legend', 'Read 500 books.', 'award', '#7A5C8E', 'reading_books', 500, true),
  ('30000000-0000-4000-8000-000000000006', null, 'fitness_1', 'First Move', 'Logged your first fitness achievement.', 'dumbbell', '#B05E4E', 'fitness_achievements', 1, true),
  ('30000000-0000-4000-8000-000000000007', null, 'fitness_10', 'Finding Rhythm', 'Logged 10 fitness achievements.', 'dumbbell', '#B05E4E', 'fitness_achievements', 10, true),
  ('30000000-0000-4000-8000-000000000008', null, 'fitness_50', 'Fitness Devotee', 'Logged 50 fitness achievements.', 'medal', '#B05E4E', 'fitness_achievements', 50, true),
  ('30000000-0000-4000-8000-000000000009', null, 'career_1', 'Career Kickoff', 'Logged your first career achievement.', 'briefcase', '#8A6A4A', 'career_achievements', 1, true),
  ('30000000-0000-4000-8000-000000000010', null, 'career_5', 'Momentum', 'Logged 5 career achievements.', 'trending-up', '#8A6A4A', 'career_achievements', 5, true),
  ('30000000-0000-4000-8000-000000000011', null, 'career_15', 'Career Trailblazer', 'Logged 15 career achievements.', 'briefcase', '#8A6A4A', 'career_achievements', 15, true),
  ('30000000-0000-4000-8000-000000000012', null, 'travel_1', 'Wanderer', 'Logged your first travel achievement.', 'plane', '#3F7F8C', 'travel_achievements', 1, true),
  ('30000000-0000-4000-8000-000000000013', null, 'travel_5', 'Collector of Places', 'Logged 5 travel achievements.', 'map-pin', '#3F7F8C', 'travel_achievements', 5, true),
  ('30000000-0000-4000-8000-000000000014', null, 'travel_15', 'World Explorer', 'Logged 15 travel achievements.', 'compass', '#3F7F8C', 'travel_achievements', 15, true),
  ('30000000-0000-4000-8000-000000000015', null, 'learning_1', 'Curious Mind', 'Logged your first learning achievement.', 'lightbulb', '#5B6C9E', 'learning_achievements', 1, true),
  ('30000000-0000-4000-8000-000000000016', null, 'learning_10', 'Lifelong Learner', 'Logged 10 learning achievements.', 'book-open-check', '#5B6C9E', 'learning_achievements', 10, true),
  ('30000000-0000-4000-8000-000000000017', null, 'learning_25', 'Scholar', 'Logged 25 learning achievements.', 'graduation-cap', '#5B6C9E', 'learning_achievements', 25, true),
  ('30000000-0000-4000-8000-000000000018', null, 'total_10', 'Ten Stories', 'Recorded 10 achievements.', 'sparkles', '#B7791F', 'achievements_total', 10, true),
  ('30000000-0000-4000-8000-000000000019', null, 'total_50', 'Fifty Chapters', 'Recorded 50 achievements.', 'sparkles', '#B7791F', 'achievements_total', 50, true),
  ('30000000-0000-4000-8000-000000000020', null, 'total_100', 'Hundred Stories', 'Recorded 100 achievements.', 'sparkles', '#B7791F', 'achievements_total', 100, true),
  ('30000000-0000-4000-8000-000000000021', null, 'journal_10', 'Reflective Mind', 'Wrote 10 journal entries.', 'feather', '#6B7F6E', 'journal_entries', 10, true),
  ('30000000-0000-4000-8000-000000000022', null, 'journal_50', 'Fifty Pages', 'Wrote 50 journal entries.', 'feather', '#6B7F6E', 'journal_entries', 50, true),
  ('30000000-0000-4000-8000-000000000023', null, 'goals_1', 'First Goal', 'Completed your first goal.', 'flag', '#2F5D50', 'goals_completed', 1, true),
  ('30000000-0000-4000-8000-000000000024', null, 'goals_5', 'Goal Achiever', 'Completed 5 goals.', 'target', '#2F5D50', 'goals_completed', 5, true),
  ('30000000-0000-4000-8000-000000000025', null, 'goals_10', 'Goal Strategist', 'Completed 10 goals.', 'trophy', '#2F5D50', 'goals_completed', 10, true)
on conflict (id) do update
set name = excluded.name,
    description = excluded.description,
    icon = excluded.icon,
    color = excluded.color,
    metric = excluded.metric,
    threshold = excluded.threshold;
