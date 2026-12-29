// Slices one STL for the MINI+ with libslic3r, and says what the print takes.
// tierra-slice <config.ini> <part.stl> <out.gcode>
#include <iostream>

#include "libslic3r/Config.hpp"
#include "libslic3r/Format/STL.hpp"
#include "libslic3r/Model.hpp"
#include "libslic3r/Print.hpp"
#include "libslic3r/PrintConfig.hpp"
#include "libslic3r/GCode/GCodeProcessor.hpp"

using namespace Slic3r;

int main(int argc, char** argv) {
    if (argc != 4) {
        std::cerr << "usage: tierra-slice <config.ini> <part.stl> <out.gcode>\n";
        return 2;
    }
    try {
        DynamicPrintConfig config = DynamicPrintConfig::full_print_config();
        config.load(std::string(argv[1]), ForwardCompatibilitySubstitutionRule::Enable);

        Model model;
        if (!load_stl(argv[2], &model))
            throw std::runtime_error("the STL could not be read");
        for (ModelObject* object : model.objects)
            object->add_instance();
        model.center_instances_around_point(Vec2d(90, 90));

        Print print;
        for (ModelObject* object : model.objects) {
            object->ensure_on_bed();
            print.auto_assign_extruders(object);
        }
        print.apply(model, config);
        if (const std::string why = print.validate(); !why.empty())
            throw std::runtime_error(why);
        print.set_status_silent();
        print.process();
        GCodeProcessorResult result;
        print.export_gcode(argv[3], &result, nullptr);

        const PrintStatistics& took = print.print_statistics();
        std::cout << "{\"time\":\"" << took.estimated_normal_print_time << "\",\"grams\":" << took.total_weight << "}" << std::endl;
        return 0;
    } catch (const std::exception& e) {
        std::cerr << e.what() << std::endl;
        return 1;
    }
}
