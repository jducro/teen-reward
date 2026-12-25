import { motion } from 'framer-motion';
import { useIntl } from 'react-intl';

export default function LoadingPage() {
    const intl = useIntl();

    return (
        <div className="p-5 pt-10 pb-20 text-center min-[900px]:px-7.5 min-[900px]:pt-7 min-[900px]:pb-24">
            <motion.div
                role="status"
                className="relative overflow-hidden rounded-3xl bg-linear-135 from-sun to-brand-warm shadow-panel p-7.5"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
            >
                <span className="absolute -top-2.5 -right-2.5 text-[80px] opacity-20" aria-hidden="true">💰</span>
                <p className="mb-2 text-sm tracking-[2px] text-white uppercase">{intl.formatMessage({ id: 'common.loading', defaultMessage: 'Loading' })}</p>
                <div className="text-[56px] font-black text-white text-shadow-[2px_2px_0_rgb(0_0_0/0.2)]">…</div>
            </motion.div>
        </div>
    );
}
