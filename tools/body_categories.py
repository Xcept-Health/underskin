import re
# Order matters: the first matching rule wins.
RULES = [
  ('skip',     r'hairs|penis|testis|epididymis|deferent|seminal|gingiva|eyebrow|intervertebral disk|lateral ventricle$|third ventricle|fourth ventricle|cerebral aqueduct|choroid plexus|interventricular foramen|veins of|septal branches|levatores costarum|eyebrow'),
  ('skin',     r'^skin$|^ear$|nasal cartilages'),
  ('heart',    r'wall of heart|valve|papillary|coronary|cardiac vein|posterior veins of left ventricle|interventricular branch|circumflex branch|marginal branch|stem of left coronary'),
  ('artery',   r'aorta|artery|arterial|brachiocephalic trunk|celiac trunk|pulmonary trunk'),
  ('vein',     r'vein|vena'),
  ('lung',     r'lung|trachea|bronch|larynx|thyroid cartilage|cricoid'),
  ('diaphragm',r'^diaphragm'),
  ('gut',      r'esophagus|stomach|duodenum|jejunum|ileum|colon|cecum|rectum|appendix'),
  ('liver',    r'liver|gallbladder|pancreas|spleen|pancreatic duct'),
  ('kidney',   r'kidney|ureter|bladder|adrenal|urethra'),
  ('nerve',    r'spinal cord|central canal|nerve|chiasm|optic tract|plexus|cauda'),
  ('brain',    r'gyrus|gyri|lobule|lobe(?! of (right|left) lung)|insula|cerebell|pons|medulla oblongata|midbrain|peduncle|thalamus|hippocamp|amygdala|septum pellucidum|lamina terminalis|habenula|tuber cinereum|caudate|putamen|corpus callosum|white matter|fornix|hypothalamus|stria|commissure|pallidus|claustrum|mammillary|pineal|pituitary'),
  ('eye',      r'eyeball'),
  ('tooth',    r'tooth'),
  ('bone',     r'costal cartilage|bone|vertebra|atlas|^axis|sacrum|coccyx|rib$|sternum|manubrium|xiphoid|clavicle|scapula|humerus|radius|^ulna|(right|left) ulna|femur|tibia|fibula|patella|calcaneus|talus|navicular|cuboid|cuneiform|metatarsal|metacarpal|phalanx|scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate|mandible|maxilla|ethmoid|vomer|hyoid|sphenoid'),
  ('muscle',   r'.'),
]
def categorize(name):
    for c, pat in RULES:
        if re.search(pat, name): return c
    return 'skip'
