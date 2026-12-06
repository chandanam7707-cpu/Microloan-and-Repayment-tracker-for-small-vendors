import { motion } from 'framer-motion';

export function Card({ className = '', pad = true, as: Tag = 'div', children, ...rest }) {
  return <Tag className={`card${pad ? '' : ' card-flush'} ${className}`} {...rest}>{children}</Tag>;
}

export function CardHead({ title, action, sub, icon: Icon }) {
  return (
    <div className="card-head">
      <div className="card-head-text">
        <h3 className="card-title">{Icon && <Icon size={18} aria-hidden="true" />}{title}</h3>
        {sub && <p className="card-sub">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

const group = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } } };
const item = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 26 } },
};

/** Parent that staggers its <Rise> children on mount. */
export function Stagger({ className = '', children, ...rest }) {
  return <motion.div className={className} variants={group} initial="hidden" animate="show" {...rest}>{children}</motion.div>;
}
export function Rise({ className = '', children, as = 'div', ...rest }) {
  const Tag = motion[as] || motion.div;
  return <Tag className={className} variants={item} {...rest}>{children}</Tag>;
}
