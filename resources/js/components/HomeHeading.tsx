import { motion } from 'framer-motion';

/** Greeting and name at the top of the parent and teen home screens. */
export default function HomeHeading({ greeting, name }: { greeting: string; name: string }) {
  return (
    <>
      <motion.p className="mb-1 text-[22px] text-neutral" initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
        {greeting}
      </motion.p>
      <motion.h1
        className="text-[32px] font-black wrap-anywhere text-brand"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.1 }}
      >
        {name}
      </motion.h1>
    </>
  );
}
